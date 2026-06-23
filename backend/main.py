"""
Parking Intelligence Dashboard — FastAPI Backend
Vismap Hackathon by Flipkart
"""

import asyncio
import json
import os
import threading
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from pipeline import run_full_pipeline, generate_model_predictions, zone_hourly_forecast
from config import load_env
import mapmyindia

load_env()  # populate Mappls credentials from backend/.env (if present)

# Comma-separated allowed origins; defaults to both Vite dev ports.
_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:3000"
    ).split(",")
    if o.strip()
]

# Simple in-memory rate-limit for /validate-congestion (triggers N Mappls API calls).
_validate_last_ts: float = 0.0
_VALIDATE_MIN_INTERVAL_S: int = 30

_cache: dict = {}

# ── Live congestion polling ───────────────────────────────────────────────────
# Stores rolling 2-hour history per zone_id (120 readings at 1-min intervals).
_live_cache: dict[int, deque] = {}
_live_lock   = threading.Lock()
_POLL_INTERVAL_S = 60    # 1 minute — real-time feel
_POLL_ZONES      = 10    # top-N hotspots to monitor
_MAX_HISTORY     = 120   # readings kept per zone  (120 × 1 min = 2 hours)

# ── SSE client registry ───────────────────────────────────────────────────────
_sse_clients: list[asyncio.Queue] = []
_sse_clients_lock = threading.Lock()
_event_loop: asyncio.AbstractEventLoop | None = None


def _build_live_payload() -> dict:
    """Build the live-congestion JSON payload (shared by REST + SSE)."""
    hotspots = _cache.get("hotspots", [])[:_POLL_ZONES]
    zones = []
    with _live_lock:
        for h in hotspots:
            history = list(_live_cache.get(h["zone_id"], []))
            latest  = history[-1] if history else None
            trend   = None
            if len(history) >= 2:
                delta = history[-1]["vc"] - history[-2]["vc"]
                trend = "up" if delta > 0.02 else "down" if delta < -0.02 else "stable"
            zones.append({
                "zone_id":        h["zone_id"],
                "location":       h["police_station"],
                "severity_label": h["severity_label"],
                "lat":            h["lat"],
                "lng":            h["lng"],
                "latest":         latest,
                "trend":          trend,
                "history":        history,
            })
    last_poll = next((z["latest"]["ts"] for z in zones if z["latest"]), None)
    return {
        "status":          "ok",
        "polled_zones":    _POLL_ZONES,
        "poll_interval_s": _POLL_INTERVAL_S,
        "last_poll":       last_poll,
        "zones":           zones,
    }


def _notify_sse_clients():
    """Push fresh live payload to every connected SSE browser tab."""
    if _event_loop is None:
        return
    try:
        payload = _build_live_payload()
        with _sse_clients_lock:
            clients = list(_sse_clients)
        for q in clients:
            _event_loop.call_soon_threadsafe(q.put_nowait, payload)
    except Exception as e:
        print(f"[sse] notify error: {e}")


def _do_poll():
    """Single poll cycle: query Mappls for top-N zones, store readings, push to SSE."""
    if not mapmyindia.has_credentials():
        return
    hotspots = _cache.get("hotspots", [])[:_POLL_ZONES]
    if not hotspots:
        return
    ts = datetime.now().isoformat(timespec="seconds")
    for h in hotspots:
        live = mapmyindia.live_congestion_at(h["lat"], h["lng"])
        if live is None:
            continue
        reading = {
            "ts":             ts,
            "vc":             live["bpr_vc_ratio"],
            "flow_pcu_hr":    live["measured_flow_pcu_hr"],
            "congestion_pct": live["live_congestion_pct"],
            "delay_s":        live["mean_delay_s"],
            "direction":      live.get("direction"),
        }
        with _live_lock:
            if h["zone_id"] not in _live_cache:
                _live_cache[h["zone_id"]] = deque(maxlen=_MAX_HISTORY)
            _live_cache[h["zone_id"]].append(reading)
        time.sleep(1.2)   # gentle pacing between Mappls calls
    # Push completed poll to all SSE subscribers
    _notify_sse_clients()


def _poll_loop():
    """Daemon thread: first poll after 15 s, then every minute."""
    time.sleep(15)
    while True:
        try:
            _do_poll()
        except Exception as e:
            print(f"[live-poll] error: {e}")
        time.sleep(_POLL_INTERVAL_S)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _event_loop
    _event_loop = asyncio.get_running_loop()
    result = run_full_pipeline()
    _cache.update(result)
    t = threading.Thread(target=_poll_loop, daemon=True, name="live-poll")
    t.start()
    yield


app = FastAPI(
    title="Parking Intelligence API",
    description="AI-powered Bengaluru parking violation analytics",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_methods=["GET"],          # API is entirely read-only
    allow_headers=["Content-Type"],
    expose_headers=["Cache-Control"],
)


@app.exception_handler(Exception)
async def _unhandled(request: Request, exc: Exception):
    """Return a generic message for unhandled errors — never expose tracebacks."""
    print(f"[error] {request.url.path} → {type(exc).__name__}: {exc}")
    return JSONResponse(status_code=500, content={"error": "Internal server error"})


@app.get("/health")
def health():
    meta = _cache.get("model_meta", {})
    return {
        "status": "ok",
        "hotspots": len(_cache.get("hotspots", [])),
        "violations": len(_cache.get("df", [])),
        "model_r2": meta.get("r2"),
    }


@app.get("/model-info")
def model_info(response: Response):
    """Metadata about the trained demand-forecasting model."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return _cache.get("model_meta", {})


@app.get("/event-zones")
def event_zones(response: Response):
    """Known event venues + their spillover-congestion risk from nearby hotspots."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return {"events": _cache.get("events", [])}


@app.get("/validate-congestion")
def validate_congestion(
    limit: int = Query(default=8, ge=1, le=8,
                       description="Number of zones to validate (max 8 — each costs one Mappls call)"),
):
    """
    Validate our congestion estimate against Mappls live traffic (ground-truth).
    Rate-limited to one call per 30 seconds to protect Mappls quota.
    """
    global _validate_last_ts
    now = time.time()
    wait = _VALIDATE_MIN_INTERVAL_S - (now - _validate_last_ts)
    if wait > 0:
        raise HTTPException(
            status_code=429,
            detail=f"Validation is rate-limited. Retry in {int(wait)+1}s.",
        )
    _validate_last_ts = now
    hotspots = _cache.get("hotspots", [])
    return mapmyindia.validate_hotspots(hotspots, limit=limit)


@app.get("/live-congestion")
def live_congestion():
    """
    Snapshot of the current live congestion readings (REST fallback).
    The preferred real-time path is GET /live-stream (SSE).
    """
    if not mapmyindia.has_credentials():
        return {"status": "credentials_required", "zones": [], "poll_interval_s": _POLL_INTERVAL_S}
    return _build_live_payload()


@app.get("/live-stream")
async def live_stream(request: Request):
    """
    Server-Sent Events endpoint — browser subscribes once and receives a push
    message after every Mappls poll (every 60 s). Heartbeat every 30 s keeps
    the connection alive through proxies.
    """
    if not mapmyindia.has_credentials():
        # Return a single event then close — frontend will fall back to polling
        async def no_creds():
            yield f"data: {json.dumps({'status': 'credentials_required', 'zones': []})}\n\n"
        return StreamingResponse(no_creds(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    queue: asyncio.Queue = asyncio.Queue()
    with _sse_clients_lock:
        _sse_clients.append(queue)

    async def generator():
        try:
            # Send current state immediately so the browser shows data on connect
            yield f"data: {json.dumps(_build_live_payload())}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=30)
                    yield f"data: {json.dumps(payload)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"   # keep proxy alive
        finally:
            with _sse_clients_lock:
                try:
                    _sse_clients.remove(queue)
                except ValueError:
                    pass

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control":    "no-cache",
            "Connection":       "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/anomalies")
def anomalies():
    """Zones whose real violations spike far above the AI forecast (residual z-score)."""
    hotspots = _cache.get("hotspots", [])
    flagged = [h for h in hotspots if h.get("anomaly_flag")]
    flagged.sort(key=lambda h: -h.get("anomaly_score", 0))
    return {
        "count": len(flagged),
        "anomalies": [
            {
                "zone_id":        h["zone_id"],
                "location":       h["police_station"],
                "location_hint":  h["location_hint"],
                "lat":            h["lat"],
                "lng":            h["lng"],
                "severity":       h["severity"],
                "severity_label": h["severity_label"],
                "anomaly_score":  h["anomaly_score"],
                "anomaly_excess": h.get("anomaly_excess"),
                "anomaly_slot":   h.get("anomaly_slot"),
                "anomaly_desc":   h["anomaly_desc"],
            }
            for h in flagged
        ],
    }


@app.get("/hotspots")
def get_hotspots(
    response: Response,
    limit:  int = Query(default=100, ge=1,  le=200),
    offset: int = Query(default=0,   ge=0),
):
    hotspots = _cache.get("hotspots", [])
    total    = len(hotspots)
    page     = hotspots[offset : offset + limit]
    response.headers["Cache-Control"] = "public, max-age=60"
    return {
        "total":       total,
        "count":       len(page),
        "offset":      offset,
        "limit":       limit,
        "next_offset": offset + len(page) if offset + len(page) < total else None,
        "hotspots":    page,
    }


@app.get("/hotspots/{zone_id}")
def get_hotspot_detail(zone_id: int):
    for h in _cache.get("hotspots", []):
        if h["zone_id"] == zone_id:
            return h
    raise HTTPException(status_code=404, detail="Zone not found")


@app.get("/zone-live-detail/{zone_id}")
def zone_live_detail(zone_id: int):
    """
    Live V/C history + per-hour RF forecast for one zone.
    Powers the zone detail modal — live traffic proof + AI prediction strip.
    """
    hotspot = next((h for h in _cache.get("hotspots", []) if h["zone_id"] == zone_id), None)
    if hotspot is None:
        raise HTTPException(status_code=404, detail="Zone not found")

    with _live_lock:
        history = list(_live_cache.get(zone_id, []))

    model       = _cache.get("model")
    zone_volume = _cache.get("zone_volume")
    forecast    = []
    if model and zone_volume:
        now     = datetime.now()
        forecast = zone_hourly_forecast(
            model, zone_id, zone_volume, now.hour, now.weekday(), horizon=6
        )

    return {
        "zone_id":         zone_id,
        "location":        hotspot["police_station"],
        "lat":             hotspot["lat"],
        "lng":             hotspot["lng"],
        "severity":        hotspot["severity"],
        "severity_label":  hotspot["severity_label"],
        "los_grade":       hotspot.get("los_grade"),
        "capacity_reduction_pct": hotspot.get("capacity_reduction_pct"),
        "area_type":       hotspot.get("area_type"),
        "live_history":    history,
        "latest_live":     history[-1] if history else None,
        "hourly_forecast": forecast,
    }


@app.get("/heatmap")
def get_heatmap(
    response: Response,
    hour:   int = Query(default=-1, ge=-1, le=23),
    sample: int = Query(default=8000, ge=100, le=15000),
):
    df = _cache.get("df")
    if df is None:
        return {"points": []}

    response.headers["Cache-Control"] = "public, max-age=300"
    subset = df if hour == -1 else df[df["hour"] == hour]
    subset = subset.sample(min(sample, len(subset)), random_state=42)

    cols = subset[["latitude", "longitude", "vehicle_weight", "hour"]].copy()
    cols["intensity"] = cols["vehicle_weight"] / 6.0
    points = cols[["latitude", "longitude", "intensity", "hour"]].rename(
        columns={"latitude": "lat", "longitude": "lng"}
    ).to_dict("records")
    return {"points": points, "total": len(subset), "filtered_hour": hour}


@app.get("/enforcement-plan")
def get_enforcement_plan():
    schedule = _cache.get("schedule", [])
    now = datetime.now()
    current_hour = now.hour

    enriched = []
    for item in schedule:
        hours_until = (item["peak_hour"] - current_hour) % 24
        item = dict(item)
        item["hours_until_peak"] = hours_until
        item["is_upcoming"] = 0 < hours_until <= 2
        item["is_active"]   = hours_until == 0
        enriched.append(item)

    enriched.sort(key=lambda x: (-x["severity"], x["peak_hour"]))

    total_savings = sum(i["estimated_savings"] for i in enriched)
    return {
        "date":              now.strftime("%A, %d %B %Y"),
        "generated_at":      now.isoformat(),
        "current_hour":      current_hour,
        "schedule":          enriched,
        "total_daily_savings": total_savings,
        "zones_covered":     len({i["zone_id"] for i in enriched}),
    }


@app.get("/analytics")
def get_analytics(response: Response):
    response.headers["Cache-Control"] = "public, max-age=60"
    return _cache.get("analytics", {})


@app.get("/congestion-heatmap")
def get_congestion_heatmap(response: Response, sample: int = Query(default=8000, ge=100, le=15000)):
    """Heatmap weighted by congestion_impact (vehicle_weight × location multiplier)."""
    response.headers["Cache-Control"] = "public, max-age=300"
    df = _cache.get("df")
    if df is None:
        return {"points": []}

    subset = df.sample(min(sample, len(df)), random_state=99)
    max_impact = float(df["congestion_impact"].max())
    cols = subset[["latitude", "longitude", "congestion_impact"]].copy()
    cols["intensity"] = cols["congestion_impact"] / max_impact
    points = cols[["latitude", "longitude", "intensity"]].rename(
        columns={"latitude": "lat", "longitude": "lng"}
    ).to_dict("records")
    return {"points": points}


@app.get("/predictions")
def get_predictions():
    """ML forecast: next surge per zone using the trained RandomForest model."""
    hotspots     = _cache.get("hotspots", [])
    model        = _cache.get("model")
    zone_volume  = _cache.get("zone_volume")
    now          = datetime.now()
    current_hour = now.hour
    current_dow  = now.weekday()   # Mon=0 .. Sun=6

    if model is None or zone_volume is None:
        return {"predictions": [], "current_hour": current_hour, "source": "unavailable"}

    alerts = generate_model_predictions(
        model, hotspots, zone_volume, current_hour, current_dow,
        horizon=6, top_n=20,
    )
    return {
        "predictions":  alerts[:10],
        "current_hour": current_hour,
        "model_r2":     _cache.get("model_meta", {}).get("r2"),
        "source":       "RandomForest demand model",
    }


@app.get("/summary")
def get_summary():
    """KPI summary for the top of the dashboard."""
    hotspots  = _cache.get("hotspots", [])
    analytics = _cache.get("analytics", {})
    schedule  = _cache.get("schedule", [])

    critical  = sum(1 for h in hotspots if h.get("severity_label") == "Critical")
    high      = sum(1 for h in hotspots if h.get("severity_label") == "High")
    anomalies = sum(1 for h in hotspots if h.get("anomaly_flag"))

    return {
        "total_violations":    analytics.get("total_violations", 0),
        "total_hotspots":      len(hotspots),
        "critical_zones":      critical,
        "high_risk_zones":     high,
        "anomaly_zones":       anomalies,
        "total_weekly_loss":   analytics.get("total_weekly_loss", 0),
        "total_monthly_loss":  analytics.get("total_monthly_loss", 0),
        "patrol_missions_today": len(schedule),
        "zones_covered_today": len({s["zone_id"] for s in schedule}),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
