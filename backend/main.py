"""
Parking Intelligence Dashboard — FastAPI Backend
Gridlock 2.0 Hackathon by Flipkart
"""

from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from pipeline import run_full_pipeline, generate_model_predictions
from config import load_env
import mapmyindia

load_env()  # populate Mappls credentials from backend/.env (if present)

_cache: dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    result = run_full_pipeline()
    _cache.update(result)
    yield


app = FastAPI(
    title="Parking Intelligence API",
    description="AI-powered Bengaluru parking violation analytics",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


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
def model_info():
    """Metadata about the trained demand-forecasting model."""
    return _cache.get("model_meta", {})


@app.get("/event-zones")
def event_zones():
    """Known event venues + their spillover-congestion risk from nearby hotspots."""
    return {"events": _cache.get("events", [])}


@app.get("/validate-congestion")
def validate_congestion(limit: int = 8):
    """Validate our congestion estimate against Mappls live traffic (ground-truth)."""
    hotspots = _cache.get("hotspots", [])
    return mapmyindia.validate_hotspots(hotspots, limit=limit)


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
                "zone_id": h["zone_id"],
                "location": h["police_station"],
                "location_hint": h["location_hint"],
                "lat": h["lat"],
                "lng": h["lng"],
                "severity": h["severity"],
                "severity_label": h["severity_label"],
                "anomaly_score": h["anomaly_score"],
                "anomaly_excess": h.get("anomaly_excess"),
                "anomaly_slot": h.get("anomaly_slot"),
                "anomaly_desc": h["anomaly_desc"],
            }
            for h in flagged
        ],
    }


@app.get("/hotspots")
def get_hotspots(limit: int = 100):
    hotspots = _cache.get("hotspots", [])
    return {
        "count": len(hotspots),
        "hotspots": hotspots[:limit],
    }


@app.get("/hotspots/{zone_id}")
def get_hotspot_detail(zone_id: int):
    for h in _cache.get("hotspots", []):
        if h["zone_id"] == zone_id:
            return h
    raise HTTPException(status_code=404, detail="Zone not found")


@app.get("/heatmap")
def get_heatmap(hour: int = -1, sample: int = 8000):
    df = _cache.get("df")
    if df is None:
        return {"points": []}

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
        item["is_active"] = hours_until == 0
        enriched.append(item)

    enriched.sort(key=lambda x: (-x["severity"], x["peak_hour"]))

    total_savings = sum(i["estimated_savings"] for i in enriched)
    return {
        "date": now.strftime("%A, %d %B %Y"),
        "generated_at": now.isoformat(),
        "current_hour": current_hour,
        "schedule": enriched,
        "total_daily_savings": total_savings,
        "zones_covered": len({i["zone_id"] for i in enriched}),
    }


@app.get("/analytics")
def get_analytics():
    return _cache.get("analytics", {})


@app.get("/congestion-heatmap")
def get_congestion_heatmap(sample: int = 8000):
    """Heatmap weighted by congestion_impact (vehicle_weight × location multiplier)."""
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
    hotspots = _cache.get("hotspots", [])
    model = _cache.get("model")
    zone_volume = _cache.get("zone_volume")
    now = datetime.now()
    current_hour = now.hour
    current_dow = now.weekday()  # Mon=0 .. Sun=6

    if model is None or zone_volume is None:
        return {"predictions": [], "current_hour": current_hour, "source": "unavailable"}

    alerts = generate_model_predictions(
        model, hotspots, zone_volume, current_hour, current_dow,
        horizon=6, top_n=20,
    )
    return {
        "predictions": alerts[:10],
        "current_hour": current_hour,
        "model_r2": _cache.get("model_meta", {}).get("r2"),
        "source": "RandomForest demand model",
    }


@app.get("/summary")
def get_summary():
    """KPI summary for the top of the dashboard."""
    hotspots = _cache.get("hotspots", [])
    analytics = _cache.get("analytics", {})
    schedule = _cache.get("schedule", [])

    critical = sum(1 for h in hotspots if h.get("severity_label") == "Critical")
    high = sum(1 for h in hotspots if h.get("severity_label") == "High")
    anomalies = sum(1 for h in hotspots if h.get("anomaly_flag"))

    return {
        "total_violations": analytics.get("total_violations", 0),
        "total_hotspots": len(hotspots),
        "critical_zones": critical,
        "high_risk_zones": high,
        "anomaly_zones": anomalies,
        "total_weekly_loss": analytics.get("total_weekly_loss", 0),
        "total_monthly_loss": analytics.get("total_monthly_loss", 0),
        "patrol_missions_today": len(schedule),
        "zones_covered_today": len({s["zone_id"] for s in schedule}),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
