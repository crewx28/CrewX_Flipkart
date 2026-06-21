"""
Mappls (MapmyIndia) ground-truth congestion validation.

Compares our HCM-proxy congestion estimate (capacity_reduction_pct) against
REAL traffic-aware travel times from Mappls, so each hotspot can be marked
"validated" when the model agrees with live road conditions.

Auth: Mappls data APIs use OAuth2 client-credentials. Set MAPPLS_CLIENT_ID and
MAPPLS_CLIENT_SECRET in backend/.env. Everything degrades gracefully (returns
status="credentials_required" / "unavailable") if creds are missing or the API
errors, so the rest of the dashboard always works offline.
"""
import json
import math
import os
import time
import urllib.parse
import urllib.request

TOKEN_URL = "https://outpost.mappls.com/api/security/oauth/token"
# Traffic-aware routing. Token-based base host.
ROUTE_URL = "https://apis.mappls.com/advancedmaps/v1/{token}/route_adv/driving/{coords}"

FREE_FLOW_KMPH = 40.0          # urban arterial free-flow reference speed
_token_cache = {"token": None, "expires_at": 0.0}


def has_credentials() -> bool:
    return bool(os.environ.get("MAPPLS_CLIENT_ID") and os.environ.get("MAPPLS_CLIENT_SECRET"))


def _http(url, data=None, headers=None, timeout=12):
    req = urllib.request.Request(
        url,
        data=urllib.parse.urlencode(data).encode() if data else None,
        headers=headers or {},
        method="POST" if data else "GET",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def get_access_token():
    """OAuth2 client-credentials token, cached until ~1 min before expiry."""
    if not has_credentials():
        return None
    now = time.time()
    if _token_cache["token"] and now < _token_cache["expires_at"]:
        return _token_cache["token"]
    try:
        payload = _http(TOKEN_URL, data={
            "grant_type": "client_credentials",
            "client_id": os.environ["MAPPLS_CLIENT_ID"],
            "client_secret": os.environ["MAPPLS_CLIENT_SECRET"],
        }, headers={"Content-Type": "application/x-www-form-urlencoded"})
        token = payload.get("access_token")
        ttl = float(payload.get("expires_in", 3600))
        _token_cache.update(token=token, expires_at=now + ttl - 60)
        return token
    except Exception as e:
        print(f"[mappls] token error: {e}")
        return None


def _offset(lat, lng, dnorth_m, deast_m):
    dlat = dnorth_m / 111_000.0
    dlng = deast_m / (111_000.0 * math.cos(math.radians(lat)))
    return lat + dlat, lng + dlng


def live_congestion_at(lat, lng):
    """
    Real congestion at a point: route a short (~1 km) segment across the zone
    with live traffic and compare travel time to free-flow.

    Returns dict {live_congestion_pct, delay_ratio, source} or None on failure.
    """
    token = get_access_token()
    if not token:
        return None
    # ~600 m segment north & south of the hotspot
    a_lat, a_lng = _offset(lat, lng, -600, 0)
    b_lat, b_lng = _offset(lat, lng, 600, 0)
    coords = f"{a_lng},{a_lat};{b_lng},{b_lat}"
    url = ROUTE_URL.format(token=token, coords=coords) + "?" + urllib.parse.urlencode({
        "geometries": "polyline", "overview": "simplified",
    })
    try:
        data = _http(url, headers={"Authorization": f"bearer {token}"})
        routes = data.get("routes") or []
        if not routes:
            return None
        dist_m = float(routes[0]["distance"])      # metres
        dur_s = float(routes[0]["duration"])       # seconds (traffic-aware)
        free_flow_s = dist_m / (FREE_FLOW_KMPH / 3.6)
        delay_ratio = dur_s / free_flow_s if free_flow_s > 0 else 1.0
        live_pct = max(0.0, min(75.0, (delay_ratio - 1.0) * 60.0))
        return {
            "live_congestion_pct": round(live_pct, 1),
            "delay_ratio": round(delay_ratio, 2),
            "source": "Mappls route_adv (traffic-aware)",
        }
    except Exception as e:
        print(f"[mappls] route error: {e}")
        return None


# Live congestion (%) above which Mappls confirms a location is genuinely congested.
CONFIRM_THRESHOLD = 25.0


def _pearson(xs, ys):
    n = len(xs)
    if n < 3:
        return None
    mx, my = sum(xs) / n, sum(ys) / n
    cov = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    vx = math.sqrt(sum((x - mx) ** 2 for x in xs))
    vy = math.sqrt(sum((y - my) ** 2 for y in ys))
    if vx == 0 or vy == 0:
        return None
    return round(cov / (vx * vy), 2)


def validate_hotspots(hotspots, limit=10):
    """
    Validate against Mappls live traffic. Our capacity_reduction_pct measures
    congestion ATTRIBUTABLE TO PARKING; Mappls measures TOTAL on-road congestion,
    so they are not directly equal. We therefore validate two honest things:

      1. Confirmation — does Mappls show real congestion (≥ threshold) at the
         zones our AI flagged? (Are our hotspots genuinely congested?)
      2. Correlation — do zones we rank as worse also show higher live congestion?
    """
    if not has_credentials():
        return {"status": "credentials_required", "results": [], "summary": None}

    results, ours_vals, live_vals, confirmed = [], [], [], 0
    for h in hotspots[:limit]:
        live = live_congestion_at(h["lat"], h["lng"])
        ours = h.get("capacity_reduction_pct")
        if live is None:
            results.append({"zone_id": h["zone_id"], "location": h["police_station"],
                            "our_estimate_pct": ours, "live_pct": None, "confirmed": None})
            continue
        lp = live["live_congestion_pct"]
        is_confirmed = lp >= CONFIRM_THRESHOLD
        confirmed += int(is_confirmed)
        ours_vals.append(ours)
        live_vals.append(lp)
        results.append({
            "zone_id": h["zone_id"],
            "location": h["police_station"],
            "our_estimate_pct": ours,
            "live_pct": lp,
            "delay_ratio": live["delay_ratio"],
            "confirmed": is_confirmed,
        })

    n = len(live_vals)
    summary = {
        "zones_checked": n,
        "confirmed": confirmed,
        "confirmation_rate": round(confirmed / n * 100, 1) if n else 0.0,
        "mean_live_congestion_pct": round(sum(live_vals) / n, 1) if n else None,
        "correlation": _pearson(ours_vals, live_vals),
        "source": "Mappls (MapmyIndia) traffic-aware routing",
        "note": "Confirmation = Mappls shows real congestion at AI-flagged zones; "
                "our % is parking-attributable, Mappls % is total congestion.",
    } if n else None

    return {"status": "ok" if n else "unavailable", "results": results, "summary": summary}
