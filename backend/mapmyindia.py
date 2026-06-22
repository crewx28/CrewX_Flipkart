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

FREE_FLOW_KMPH   = 40.0          # urban arterial free-flow reference speed (Bengaluru)
ROAD_CAPACITY    = 1_800         # PCU/hr — standard urban arterial capacity
BPR_ALPHA        = 0.15          # BPR volume-delay function: t = t0*(1 + α*(V/C)^β)
BPR_BETA         = 4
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


def _bpr_vc(delay_ratio: float) -> float:
    """
    Invert the BPR volume-delay function to get V/C from measured delay ratio.
        t/t0 = 1 + α*(V/C)^β
        V/C  = ((t/t0 - 1) / α)^(1/β)
    Clamped to [0, 1.5] (beyond 1.5 road is severely over-capacity).
    """
    inner = (delay_ratio - 1.0) / BPR_ALPHA
    if inner <= 0:
        return 0.0
    return min(1.5, inner ** (1.0 / BPR_BETA))


def _route_segment(token, lat_a, lng_a, lat_b, lng_b):
    """
    Call Mappls route_adv for one segment and return (delay_ratio, dist_m, dur_s).
    Returns None on API error or missing data.
    """
    coords = f"{lng_a},{lat_a};{lng_b},{lat_b}"
    url = ROUTE_URL.format(token=token, coords=coords) + "?" + urllib.parse.urlencode({
        "geometries": "polyline", "overview": "simplified",
    })
    try:
        data   = _http(url, headers={"Authorization": f"bearer {token}"})
        routes = data.get("routes") or []
        if not routes:
            return None
        dist_m = float(routes[0]["distance"])
        dur_s  = float(routes[0]["duration"])
        free_s = dist_m / (FREE_FLOW_KMPH / 3.6)
        if free_s <= 0:
            return None
        return (dur_s / free_s, dist_m, dur_s)
    except Exception as e:
        print(f"[mappls] route error: {e}")
        return None


def live_congestion_at(lat, lng):
    """
    Real congestion at a point using Mappls probe-vehicle travel times.

    Measures TWO ~1.2 km segments crossing the hotspot (N-S and E-W) and
    picks the worst direction — parking blocks whichever approach is dominant.
    BPR volume-delay inversion converts the delay ratio to empirical V/C.

    Returns dict with:
      live_congestion_pct   – simple linear congestion proxy (confirmation gate)
      delay_ratio           – max(t_live/t_freeflow) across both directions
      bpr_vc_ratio          – V/C derived from BPR function
      measured_flow_pcu_hr  – PCU/hr inferred from V/C × road capacity
      mean_delay_s          – extra seconds per vehicle vs free-flow
      person_hours_lost_hr  – flow × delay in hours (productivity lost)
      direction             – which direction was worst ("N-S" or "E-W")
      source                – data attribution string
    """
    token = get_access_token()
    if not token:
        return None

    # N-S segment: 600 m south → 600 m north
    a_lat, a_lng = _offset(lat, lng, -600,   0)
    b_lat, b_lng = _offset(lat, lng,  600,   0)
    res_ns = _route_segment(token, a_lat, a_lng, b_lat, b_lng)

    # E-W segment: 600 m west → 600 m east
    c_lat, c_lng = _offset(lat, lng,   0, -600)
    d_lat, d_lng = _offset(lat, lng,   0,  600)
    res_ew = _route_segment(token, c_lat, c_lng, d_lat, d_lng)

    if res_ns is None and res_ew is None:
        return None

    # Take worst (most delayed) direction — parking blocks the critical approach
    delay_ns   = res_ns[0] if res_ns else 1.0
    delay_ew   = res_ew[0] if res_ew else 1.0
    worst      = "N-S" if delay_ns >= delay_ew else "E-W"
    delay_ratio = max(delay_ns, delay_ew)

    vc           = _bpr_vc(delay_ratio)
    flow_pcu_hr  = round(vc * ROAD_CAPACITY)
    # Use best-available dur/free for delay_s
    _res = res_ns if worst == "N-S" else res_ew
    dur_s   = _res[2]
    free_s  = _res[1] / (FREE_FLOW_KMPH / 3.6)
    mean_delay_s = max(0.0, dur_s - free_s)
    person_hr    = round(flow_pcu_hr * (mean_delay_s / 3600.0), 2)
    live_pct     = max(0.0, min(75.0, (delay_ratio - 1.0) * 60.0))

    return {
        "live_congestion_pct":  round(live_pct, 1),
        "delay_ratio":          round(delay_ratio, 3),
        "bpr_vc_ratio":         round(vc, 3),
        "measured_flow_pcu_hr": flow_pcu_hr,
        "mean_delay_s":         round(mean_delay_s, 1),
        "person_hours_lost_hr": person_hr,
        "direction":            worst,
        "source": "Mappls route_adv · N-S + E-W dual-axis BPR measurement",
    }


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
    Validate against Mappls live traffic. Returns two tiers of evidence:

    Tier 1 — Confirmation (already existed):
      Does Mappls show real congestion (≥ threshold) at the zones our AI flagged?

    Tier 2 — Measured Flow Impact (NEW — closes the "actual traffic flow" gap):
      Using the BPR volume-delay function on Mappls probe-vehicle travel times,
      derive empirical V/C ratio, PCU/hr, and person-hours lost per zone.
      This converts Mappls from a yes/no confirmation into a quantitative
      traffic-flow measurement that can be compared directly to our AI model.
    """
    if not has_credentials():
        return {"status": "credentials_required", "results": [], "summary": None}

    results = []
    ours_vals, live_vals = [], []
    model_pcu_vals, measured_pcu_vals = [], []
    confirmed = 0
    total_person_hrs = 0.0

    for h in hotspots[:limit]:
        live = live_congestion_at(h["lat"], h["lng"])
        ours = h.get("capacity_reduction_pct")
        model_pcu = h.get("pcu_impacted_per_hour", 0)

        if live is None:
            results.append({
                "zone_id":          h["zone_id"],
                "location":         h["police_station"],
                "our_estimate_pct": ours,
                "live_pct":         None,
                "confirmed":        None,
            })
            continue

        lp            = live["live_congestion_pct"]
        is_confirmed  = lp >= CONFIRM_THRESHOLD
        confirmed    += int(is_confirmed)
        ours_vals.append(ours)
        live_vals.append(lp)
        model_pcu_vals.append(model_pcu)
        measured_pcu_vals.append(live["measured_flow_pcu_hr"])
        total_person_hrs += live["person_hours_lost_hr"]

        results.append({
            "zone_id":              h["zone_id"],
            "location":             h["police_station"],
            "our_estimate_pct":     ours,
            "live_pct":             lp,
            "delay_ratio":          live["delay_ratio"],
            "confirmed":            is_confirmed,
            # BPR-derived measured flow metrics
            "bpr_vc_ratio":         live["bpr_vc_ratio"],
            "measured_flow_pcu_hr": live["measured_flow_pcu_hr"],
            "model_pcu_hr":         model_pcu,
            "mean_delay_s":         live["mean_delay_s"],
            "person_hours_lost_hr": live["person_hours_lost_hr"],
        })

    n = len(live_vals)
    pcu_corr = _pearson(model_pcu_vals, measured_pcu_vals)
    summary = {
        "zones_checked":            n,
        "confirmed":                confirmed,
        "confirmation_rate":        round(confirmed / n * 100, 1) if n else 0.0,
        "mean_live_congestion_pct": round(sum(live_vals) / n, 1) if n else None,
        "correlation":              _pearson(ours_vals, live_vals),
        # Tier-2: aggregate measured-flow metrics
        "mean_bpr_vc":              round(sum(r["bpr_vc_ratio"] for r in results if r.get("bpr_vc_ratio") is not None) / n, 3) if n else None,
        "total_measured_flow_pcu_hr": sum(r["measured_flow_pcu_hr"] for r in results if r.get("measured_flow_pcu_hr") is not None),
        "total_person_hours_lost_hr": round(total_person_hrs, 1),
        "model_vs_measured_pcu_corr": pcu_corr,
        "source": "Mappls (MapmyIndia) probe-vehicle traffic-aware routing",
        "method": "BPR volume-delay function: V/C = ((t/t0 − 1) / 0.15)^0.25",
        "note": (
            "Tier 1 — Confirmation: does Mappls show real congestion at AI-flagged zones? "
            "Tier 2 — Measured flow: BPR inversion of Mappls probe-vehicle delay gives "
            "empirical V/C ratio and PCU/hr, directly measuring parking's traffic-flow impact."
        ),
    } if n else None

    return {"status": "ok" if n else "unavailable", "results": results, "summary": summary}
