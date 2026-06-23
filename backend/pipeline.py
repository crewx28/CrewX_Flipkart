"""
Parking Intelligence ML Pipeline
Processes Bengaluru traffic violation data to find hotspots,
compute severity scores, and generate enforcement recommendations.
"""

import ast
import math
import os
from collections import Counter
from datetime import datetime

import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

CSV_PATH = os.environ.get(
    "CSV_PATH",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "jan to may police violation_anonymized791b166.csv")),
)

PARKING_VIOLATIONS = {
    "WRONG PARKING",
    "NO PARKING",
    "PARKING IN A MAIN ROAD",
    "PARKING ON FOOTPATH",
    "DOUBLE PARKING",
    "PARKING NEAR BUSTOP/SCHOOL/HOSPITAL ETC",
    "PARKING NEAR ROAD CROSSING",
    "PARKING NEAR TRAFFIC LIGHT OR ZEBRA CROSS",
    "PARKING OPPOSITE TO ANOTHER PARKED VEHICLE",
    "PARKING OTHER THAN BUS STOP",
}

VEHICLE_WEIGHTS = {
    "HGV": 6, "LORRY/GOODS VEHICLE": 6, "MINI LORRY": 6, "TANKER": 6,
    "PRIVATE BUS": 5, "TOURIST BUS": 5, "BUS (BMTC/KSRTC)": 5,
    "FACTORY BUS": 5, "SCHOOL VEHICLE": 5,
    "MAXI-CAB": 4, "TEMPO": 4, "LGV": 4,
    "JEEP": 3, "CAR": 3, "VAN": 3,
    "PASSENGER AUTO": 2, "GOODS AUTO": 2,
    "SCOOTER": 1, "MOTOR CYCLE": 1, "MOPED": 1,
    "TRACTOR": 3, "OTHERS": 2,
}

# Approx lat/lng per meter in Bengaluru (lat 12.9°, lng 77.6°)
M_PER_DEG_LAT = 111_000
M_PER_DEG_LNG = 108_000

# Traffic-engineering congestion multiplier per violation type
# Higher = more carriageway capacity lost (Bengaluru HCM-equivalent)
CONGESTION_MULTIPLIERS = {
    "DOUBLE PARKING":                              3.0,  # Full lane blocked
    "PARKING NEAR TRAFFIC LIGHT OR ZEBRA CROSS":  2.8,  # Queue spillback at signal
    "PARKING NEAR ROAD CROSSING":                  2.5,  # Sight-line + conflict zone
    "PARKING OPPOSITE TO ANOTHER PARKED VEHICLE":  2.2,  # Effective 1-lane choke
    "PARKING IN A MAIN ROAD":                      2.0,  # Arterial capacity loss
    "PARKING NEAR BUSTOP/SCHOOL/HOSPITAL ETC":     1.8,  # Bus conflict + peds
    "PARKING OTHER THAN BUS STOP":                 1.5,
    "PARKING ON FOOTPATH":                         1.4,  # Peds spill to carriageway
    "WRONG PARKING":                               1.2,
    "NO PARKING":                                  1.0,  # Baseline
}

# Violation types that imply the zone sits at an intersection / signalised junction
INTERSECTION_VIOLATIONS = {
    "PARKING NEAR TRAFFIC LIGHT OR ZEBRA CROSS",
    "PARKING NEAR ROAD CROSSING",
}
# Violation types that imply an arterial / main carriageway location
ARTERIAL_VIOLATIONS = {"PARKING IN A MAIN ROAD"}

# Typical Bengaluru urban arterial (2-lane, each direction)
ROAD_CAPACITY_PCU_PER_HR = 1_800   # PCU/hr total for carriageway
TYPICAL_PEAK_HRS = 4               # Hours per day with significant congestion
AVG_VEHICLE_OCCUPANCY = 1.3        # persons / vehicle (urban India average)
AVG_DELAY_PER_VEHICLE_HR = 0.25   # 15 min added delay per vehicle per incident


# ─── Points of Interest (Bengaluru) ─────────────────────────────────────────────
# Used to classify WHY a zone is a hotspot: metro spillover, commercial demand,
# or event-driven surge. (name, lat, lng). Coordinates are approximate landmarks.
METRO_STATIONS = [
    ("Majestic (Kempegowda) Metro", 12.9756, 77.5727),
    ("MG Road Metro", 12.9756, 77.6196),
    ("Cubbon Park Metro", 12.9757, 77.5929),
    ("Vidhana Soudha Metro", 12.9794, 77.5912),
    ("Trinity Metro", 12.9728, 77.6173),
    ("Indiranagar Metro", 12.9784, 77.6408),
    ("Baiyappanahalli Metro", 12.9906, 77.6536),
    ("Rajajinagar Metro", 12.9915, 77.5556),
    ("Yeshwanthpur Metro", 13.0234, 77.5510),
    ("Peenya Metro", 13.0290, 77.5190),
    ("Nagasandra Metro", 13.0480, 77.5000),
    ("Banashankari Metro", 12.9255, 77.5468),
    ("Jayanagar Metro", 12.9300, 77.5800),
    ("JP Nagar Metro", 12.9077, 77.5853),
    ("South End Circle Metro", 12.9380, 77.5730),
    ("KR Market Metro", 12.9617, 77.5806),
    ("Lalbagh Metro", 12.9507, 77.5848),
    ("Mysore Road Metro", 12.9460, 77.5320),
    ("Silk Board / Central Silk Board", 12.9172, 77.6228),
    ("Whitefield (Kadugodi) Metro", 12.9959, 77.7585),
]

COMMERCIAL_HUBS = [
    ("Brigade Road", 12.9719, 77.6085),
    ("Commercial Street", 12.9826, 77.6090),
    ("Chickpet Market", 12.9690, 77.5780),
    ("Koramangala", 12.9352, 77.6245),
    ("Marathahalli", 12.9591, 77.6974),
    ("Jayanagar 4th Block", 12.9250, 77.5938),
    ("Malleshwaram", 13.0035, 77.5709),
    ("HSR Layout", 12.9116, 77.6474),
    ("BTM Layout", 12.9166, 77.6101),
    ("Electronic City", 12.8452, 77.6602),
    ("Indiranagar 100ft Road", 12.9719, 77.6412),
    ("Whitefield ITPL", 12.9856, 77.7367),
]

# Event venues — known to cause spillover congestion on event days
EVENT_VENUES = [
    ("M. Chinnaswamy Stadium", 12.9788, 77.5996, "Cricket / IPL — 40k capacity"),
    ("Sree Kanteerava Stadium", 12.9676, 77.5954, "Football / athletics"),
    ("Palace Grounds", 13.0070, 77.5900, "Concerts / exhibitions / weddings"),
    ("Bangalore Palace", 13.0000, 77.5920, "Concerts / large events"),
    ("UB City Mall", 12.9716, 77.5960, "Luxury retail / events"),
    ("Freedom Park", 12.9790, 77.5810, "Rallies / public events"),
    ("Kanteerava Indoor Stadium", 12.9663, 77.5946, "Indoor sports / events"),
]

# How close a zone must be to a POI to be attributed to it (metres)
POI_RADIUS_M = 700


def _haversine_m(lat1, lng1, lat2, lng2):
    R = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def _nearest(lat, lng, poi_list):
    """Return (name, distance_m, extra) of the nearest POI in the list."""
    best = None
    for poi in poi_list:
        name, plat, plng = poi[0], poi[1], poi[2]
        extra = poi[3] if len(poi) > 3 else None
        d = _haversine_m(lat, lng, plat, plng)
        if best is None or d < best[1]:
            best = (name, d, extra)
    return best


def tag_hotspots_with_poi(hotspots):
    """
    Classify each zone by area type based on the nearest landmark.
    Priority when several are in range: event venue > metro > commercial.
    Adds: area_type, poi_name, poi_distance_m, near_metro, near_event.
    """
    for h in hotspots:
        lat, lng = h["lat"], h["lng"]
        m_name, m_dist, _ = _nearest(lat, lng, METRO_STATIONS)
        c_name, c_dist, _ = _nearest(lat, lng, COMMERCIAL_HUBS)
        e_name, e_dist, _ = _nearest(lat, lng, EVENT_VENUES)

        h["near_metro"] = m_dist <= POI_RADIUS_M
        h["near_event"] = e_dist <= POI_RADIUS_M
        h["nearest_metro"] = m_name
        h["nearest_metro_m"] = int(m_dist)

        # Choose primary attribution by priority + proximity
        candidates = []
        if e_dist <= POI_RADIUS_M:
            candidates.append(("Event Venue", e_name, e_dist, 0))
        if m_dist <= POI_RADIUS_M:
            candidates.append(("Metro Spillover", m_name, m_dist, 1))
        if c_dist <= POI_RADIUS_M:
            candidates.append(("Commercial Area", c_name, c_dist, 2))

        if candidates:
            candidates.sort(key=lambda x: (x[3], x[2]))  # priority, then distance
            area_type, poi_name, poi_dist, _ = candidates[0]
        else:
            area_type, poi_name, poi_dist = "Residential / Mixed", None, None

        h["area_type"] = area_type
        h["poi_name"] = poi_name
        h["poi_distance_m"] = int(poi_dist) if poi_dist is not None else None

    return hotspots


def event_zones_overlay(hotspots):
    """Build the event-venue overlay payload, annotated with nearby hotspot risk."""
    overlay = []
    for name, lat, lng, desc in EVENT_VENUES:
        nearby = [
            h for h in hotspots
            if _haversine_m(lat, lng, h["lat"], h["lng"]) <= 1_000
        ]
        nearby.sort(key=lambda h: -h["severity"])
        overlay.append({
            "name": name,
            "lat": lat,
            "lng": lng,
            "description": desc,
            "nearby_hotspots": len(nearby),
            "max_severity": round(nearby[0]["severity"], 1) if nearby else 0.0,
            "top_zone": nearby[0]["police_station"] if nearby else None,
            "surge_note": (
                "High spillover risk on event days" if nearby and nearby[0]["severity"] >= 60
                else "Moderate spillover risk on event days" if nearby
                else "Low baseline parking activity"
            ),
        })
    return overlay


# ─── Predictive demand model ─────────────────────────────────────────────────────
def train_demand_model(df):
    """
    Train a RandomForest regressor to PREDICT expected violation volume for any
    (zone, day-of-week, hour) slot — turning historical patterns into a real
    forecasting model. Returns (model, metadata, zone_volume_series).
    """
    zoned = df[df["zone_id"] != -1].copy()

    # Aggregate to per-slot counts, then complete the grid (fill empty slots with 0)
    agg = (
        zoned.groupby(["zone_id", "day_of_week", "hour"])
        .size()
        .reset_index(name="count")
    )
    zones = sorted(agg["zone_id"].unique())
    full_index = pd.MultiIndex.from_product(
        [zones, range(7), range(24)], names=["zone_id", "day_of_week", "hour"]
    )
    agg = (
        agg.set_index(["zone_id", "day_of_week", "hour"])
        .reindex(full_index, fill_value=0)
        .reset_index()
    )

    # Features
    zone_volume = zoned.groupby("zone_id").size()
    agg["zone_volume"] = agg["zone_id"].map(zone_volume).astype(float)
    agg["hour_sin"] = np.sin(2 * np.pi * agg["hour"] / 24)
    agg["hour_cos"] = np.cos(2 * np.pi * agg["hour"] / 24)
    agg["is_weekend"] = agg["day_of_week"].isin([5, 6]).astype(int)

    feature_cols = ["zone_volume", "hour", "hour_sin", "hour_cos", "day_of_week", "is_weekend"]
    X = agg[feature_cols]
    y = agg["count"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    model = RandomForestRegressor(
        n_estimators=140, max_depth=14, min_samples_leaf=3,
        n_jobs=-1, random_state=42,
    )
    model.fit(X_train, y_train)

    pred_test = model.predict(X_test)
    meta = {
        "model": "RandomForestRegressor",
        "target": "violations per (zone, day-of-week, hour) slot",
        "features": feature_cols,
        "r2": round(float(r2_score(y_test, pred_test)), 3),
        "mae": round(float(mean_absolute_error(y_test, pred_test)), 2),
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "importances": {
            f: round(float(imp), 3)
            for f, imp in zip(feature_cols, model.feature_importances_)
        },
    }
    return model, meta, zone_volume


def _model_predict(model, zone_id, zone_volume, day_of_week, hour):
    feats = pd.DataFrame([{
        "zone_volume": float(zone_volume.get(zone_id, 0)),
        "hour": hour,
        "hour_sin": np.sin(2 * np.pi * hour / 24),
        "hour_cos": np.cos(2 * np.pi * hour / 24),
        "day_of_week": day_of_week,
        "is_weekend": 1 if day_of_week in (5, 6) else 0,
    }])
    return float(model.predict(feats)[0])


def zone_hourly_forecast(model, zone_id, zone_volume, current_hour, current_dow, horizon=6):
    """Per-hour RF predictions for one zone: current hour + next `horizon` hours."""
    day_preds = [_model_predict(model, zone_id, zone_volume, current_dow, hr) for hr in range(24)]
    zone_max  = max(day_preds) or 1.0
    result = []
    for step in range(horizon + 1):
        hr  = (current_hour + step) % 24
        val = day_preds[hr]
        result.append({
            "hour":                 hr,
            "step":                 step,
            "predicted_violations": round(val, 1),
            "risk_probability":     round(min(1.0, val / zone_max), 2),
            "is_current":           step == 0,
        })
    return result


def generate_model_predictions(model, hotspots, zone_volume, current_hour,
                               current_dow, horizon=6, top_n=20):
    """
    Use the trained model to forecast the next surge per zone within `horizon`
    hours. Produces a probability-style risk score = predicted / zone's own peak.
    """
    alerts = []
    for h in hotspots[:top_n]:
        zid = h["zone_id"]
        # Zone's own daily max predicted volume (for normalising into a 0–1 risk)
        day_preds = [
            _model_predict(model, zid, zone_volume, current_dow, hr)
            for hr in range(24)
        ]
        zone_max = max(day_preds) or 1.0

        # Best (highest predicted) hour within the horizon
        best_hr, best_val = None, -1.0
        for step in range(1, horizon + 1):
            hr = (current_hour + step) % 24
            val = day_preds[hr]
            if val > best_val:
                best_val, best_hr = val, hr

        if best_hr is None:
            continue

        risk = round(min(1.0, best_val / zone_max), 2)
        diff = (best_hr - current_hour) % 24
        alerts.append({
            "zone_id": zid,
            "location": h["police_station"],
            "location_hint": h["location_hint"],
            "area_type": h.get("area_type"),
            "lat": h["lat"],
            "lng": h["lng"],
            "predicted_hour": best_hr,
            "hours_until": diff,
            "predicted_violations": round(best_val, 1),
            "risk_probability": risk,
            "severity": h["severity"],
            "severity_label": h["severity_label"],
            "message": (
                f"{h['police_station']} forecast to surge at {best_hr:02d}:00 "
                f"({int(risk * 100)}% of peak load, in {diff} hr{'s' if diff != 1 else ''})"
            ),
        })

    # Highest risk first, then soonest
    alerts.sort(key=lambda x: (-x["risk_probability"], x["hours_until"]))
    return alerts


def compute_anomalies(df, model, zone_volume, hotspots):
    """
    Detect zones whose real violation counts SPIKE far above the model's
    forecast — i.e. unpredictable surges the RandomForest under-predicts.
    Uses the residual z-score (actual − predicted) per (zone, dow, hour) slot.
    Annotates each hotspot in place with anomaly_* fields.
    """
    zoned = df[df["zone_id"] != -1]
    agg = (
        zoned.groupby(["zone_id", "day_of_week", "hour"])
        .size()
        .reset_index(name="count")
    )
    agg["zone_volume"] = agg["zone_id"].map(zone_volume).astype(float)
    agg["hour_sin"] = np.sin(2 * np.pi * agg["hour"] / 24)
    agg["hour_cos"] = np.cos(2 * np.pi * agg["hour"] / 24)
    agg["is_weekend"] = agg["day_of_week"].isin([5, 6]).astype(int)
    feats = ["zone_volume", "hour", "hour_sin", "hour_cos", "day_of_week", "is_weekend"]
    agg["pred"] = model.predict(agg[feats])
    agg["resid"] = agg["count"] - agg["pred"]

    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    hmap = {h["zone_id"]: h for h in hotspots}

    # Per-zone peak residual (worst under-prediction)
    peaks = []
    for zid, g in agg.groupby("zone_id"):
        std = float(g["resid"].std()) or 1.0
        row = g.loc[g["resid"].idxmax()]
        peaks.append({
            "zone_id": int(zid),
            "z": float(row["resid"] / std),
            "excess": int(round(row["resid"])),
            "dow": int(row["day_of_week"]),
            "hour": int(row["hour"]),
            "count": int(row["count"]),
        })

    # Anomaly = top decile across ALL zones (relative), with a meaningful
    # absolute spike. Almost every zone has a right-skewed peak, so a fixed
    # z-cutoff flags everything — we instead surface only the worst offenders.
    z_values = np.array([p["z"] for p in peaks])
    z_cutoff = float(np.percentile(z_values, 90)) if len(z_values) else 99.0

    for p in peaks:
        h = hmap.get(p["zone_id"])
        if h is None:
            continue
        flag = bool(p["z"] >= z_cutoff and p["excess"] >= 15)
        h["anomaly_score"] = round(p["z"], 2)
        h["anomaly_flag"] = flag
        h["anomaly_slot"] = {"day": days[p["dow"]], "hour": p["hour"]}
        h["anomaly_excess"] = p["excess"]
        h["anomaly_desc"] = (
            f"Unexpected spike on {days[p['dow']]} at {p['hour']:02d}:00 — "
            f"{p['excess']} violations above AI forecast"
            if flag else None
        )

    # Defaults for any zone the model didn't cover
    for h in hotspots:
        h.setdefault("anomaly_score", 0.0)
        h.setdefault("anomaly_flag", False)
        h.setdefault("anomaly_desc", None)

    return hotspots


def _parse_violations(value):
    try:
        result = ast.literal_eval(str(value))
        return result if isinstance(result, list) else [result]
    except Exception:
        return []


def load_and_process() -> pd.DataFrame:
    df = pd.read_csv(CSV_PATH)

    df["violations"] = df["violation_type"].apply(_parse_violations)
    df["is_parking"] = df["violations"].apply(
        lambda vs: any(v in PARKING_VIOLATIONS for v in vs)
    )
    df = df[df["is_parking"]].copy()

    df["created_at"] = pd.to_datetime(df["created_datetime"], format="mixed", utc=True)
    # Convert to IST (UTC+5:30) for meaningful hour-of-day patterns
    df["created_at_ist"] = df["created_at"].dt.tz_convert("Asia/Kolkata")
    df["hour"] = df["created_at_ist"].dt.hour
    df["day_of_week"] = df["created_at_ist"].dt.dayofweek
    df["month"] = df["created_at_ist"].dt.month
    df["is_weekend"] = df["day_of_week"].isin([5, 6])
    df["vehicle_weight"] = df["vehicle_type"].map(VEHICLE_WEIGHTS).fillna(2)

    # Congestion multiplier: worst (most impactful) violation type in the record
    df["congestion_mult"] = df["violations"].apply(
        lambda vs: max((CONGESTION_MULTIPLIERS.get(v, 1.0) for v in vs), default=1.0)
    )
    # Composite congestion impact per record = vehicle PCU weight × location multiplier
    df["congestion_impact"] = df["vehicle_weight"] * df["congestion_mult"]

    df = df.dropna(subset=["latitude", "longitude"])
    df = df[
        df["latitude"].between(12.7, 13.4) & df["longitude"].between(77.4, 77.8)
    ].copy()

    return df.reset_index(drop=True)


def run_clustering(df: pd.DataFrame):
    """
    Fine-grained DBSCAN on sampled violation points.
    eps ≈ 400 m, min_samples=15 gives natural road-level hotspot clusters.
    Zone assignments are then propagated back to the full dataset via
    a nearest-neighbour lookup on cluster centroids.
    """
    import warnings
    from sklearn.neighbors import BallTree

    # Sample for DBSCAN efficiency (preserve geographic spread)
    sample_size = min(40_000, len(df))
    sample = df.sample(sample_size, random_state=42)

    # Haversine DBSCAN — eps in radians
    # 400 m ≈ 0.4 / 6371 = 6.28e-5 radians
    eps_rad = 400 / 6_371_000
    coords_rad = np.radians(sample[["latitude", "longitude"]].values)

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        db = DBSCAN(
            eps=eps_rad, min_samples=15,
            algorithm="ball_tree", metric="haversine", n_jobs=-1,
        ).fit(coords_rad)

    sample = sample.copy()
    sample["zone_id"] = db.labels_

    # Compute cluster centroids
    valid = sample[sample["zone_id"] != -1]
    if valid.empty:
        df["zone_id"] = -1
        return df, pd.DataFrame()

    centroids = (
        valid.groupby("zone_id")[["latitude", "longitude"]]
        .mean()
        .reset_index()
    )

    # Assign all violations to nearest centroid (within 800 m)
    tree = BallTree(
        np.radians(centroids[["latitude", "longitude"]].values),
        metric="haversine",
    )
    all_coords = np.radians(df[["latitude", "longitude"]].values)
    dist, idx = tree.query(all_coords, k=1)

    max_dist_rad = 800 / 6_371_000
    df = df.copy()
    df["zone_id"] = centroids["zone_id"].iloc[idx.flatten()].values
    df.loc[dist.flatten() > max_dist_rad, "zone_id"] = -1
    df["zone_id"] = df["zone_id"].astype(int)

    return df, centroids


def compute_hotspots(df: pd.DataFrame, active_cells: pd.DataFrame):
    """Compute per-zone statistics and severity scores."""
    zoned = df[df["zone_id"] != -1]

    groups = zoned.groupby("zone_id")
    hotspots = []

    for zone_id, group in groups:
        count = len(group)
        peak_count = int(
            ((group["hour"] >= 7) & (group["hour"] <= 10)
             | (group["hour"] >= 17) & (group["hour"] <= 21)).sum()
        )
        avg_weight = float(group["vehicle_weight"].mean())

        # Top violation types in this zone
        all_v = []
        for vs in group["violations"]:
            all_v.extend(vs)
        top_violations = Counter(all_v).most_common(3)

        # Road context — where on the network this zone chokes traffic
        n_all = len(all_v) or 1
        intersection_share = sum(1 for v in all_v if v in INTERSECTION_VIOLATIONS) / n_all
        mainroad_share = sum(1 for v in all_v if v in ARTERIAL_VIOLATIONS) / n_all
        if intersection_share >= 0.15:
            road_context = "Intersection / Signal"
        elif mainroad_share >= 0.30:
            road_context = "Arterial / Main Road"
        else:
            road_context = "Mid-block Street"

        # Hourly distribution
        hour_dist = {int(h): int(c) for h, c in group["hour"].value_counts().items()}
        dow_dist = {int(d): int(c) for d, c in group["day_of_week"].value_counts().items()}

        # Geographic center
        lat = float(group["latitude"].mean())
        lng = float(group["longitude"].mean())

        # Best location label
        station = (
            group["police_station"].mode().iloc[0]
            if not group["police_station"].empty else "Unknown"
        )
        # Try to extract a street name from the location string
        raw_loc = group["location"].dropna()
        location_hint = ""
        if not raw_loc.empty:
            parts = raw_loc.mode().iloc[0].split(",")
            location_hint = parts[0].strip() if parts else ""

        # Vehicle type breakdown
        vehicle_counts = {
            str(k): int(v)
            for k, v in group["vehicle_type"].value_counts().head(5).items()
        }

        # Monthly trend within zone
        monthly = {int(m): int(c) for m, c in group["month"].value_counts().items()}

        # ── Congestion Impact Metrics (traffic-engineering) ────────────────
        avg_cong_mult  = float(group["congestion_mult"].mean())
        total_cong_imp = float(group["congestion_impact"].sum())

        # Road capacity reduction (%):
        # Any illegal parking on Bengaluru urban roads loses ≥15% capacity (HCM urban).
        # Worse violation types multiply further. Cap at 75%.
        capacity_reduction_pct = round(min(75.0, 15.0 + (avg_cong_mult - 1.0) * 28), 1)

        # PCUs impacted per hour in peak time
        pcu_per_hr = round(ROAD_CAPACITY_PCU_PER_HR * capacity_reduction_pct / 100, 0)

        # Person-hours lost per day across all peak hours
        person_hrs_lost = round(
            pcu_per_hr * TYPICAL_PEAK_HRS * AVG_VEHICLE_OCCUPANCY * AVG_DELAY_PER_VEHICLE_HR, 1
        )

        # Level of Service grade (HCM v/c-based proxy)
        if capacity_reduction_pct >= 55:
            los_grade = "F"
        elif capacity_reduction_pct >= 42:
            los_grade = "E"
        elif capacity_reduction_pct >= 30:
            los_grade = "D"
        elif capacity_reduction_pct >= 18:
            los_grade = "C"
        elif capacity_reduction_pct >= 8:
            los_grade = "B"
        else:
            los_grade = "A"

        # Visual radius for congestion circle on map (metres, proportional to impact)
        congestion_radius_m = int(300 + capacity_reduction_pct * 18)

        hotspots.append({
            "zone_id": int(zone_id),
            "lat": lat,
            "lng": lng,
            "count": count,
            "peak_count": peak_count,
            "avg_vehicle_weight": avg_weight,
            "top_violations": [{"type": t, "count": c} for t, c in top_violations],
            "hour_distribution": hour_dist,
            "dow_distribution": dow_dist,
            "monthly_distribution": monthly,
            "police_station": station,
            "location_hint": location_hint,
            "vehicle_breakdown": vehicle_counts,
            "road_context": road_context,
            "intersection_share": round(intersection_share, 2),
            # Congestion impact metrics
            "avg_congestion_multiplier": round(avg_cong_mult, 2),
            "total_congestion_score": round(total_cong_imp, 1),
            "capacity_reduction_pct": capacity_reduction_pct,
            "pcu_impacted_per_hour": int(pcu_per_hr),
            "person_hours_lost_daily": person_hrs_lost,
            "los_grade": los_grade,
            "congestion_radius_m": congestion_radius_m,
        })

    if not hotspots:
        return []

    max_log = np.log1p(max(h["count"] for h in hotspots))

    for h in hotspots:
        # Log-normalised so clusters with 500 vs 5000 violations still show meaningful difference
        freq_score = (np.log1p(h["count"]) / max_log) * 60
        peak_ratio = h["peak_count"] / max(h["count"], 1)
        time_score = peak_ratio * 25
        vehicle_score = (h["avg_vehicle_weight"] / 6.0) * 15
        h["severity"] = round(min(100.0, freq_score + time_score + vehicle_score), 1)

        # Labels are assigned after sorting (percentile-based) below

        # Peak hours: top 3
        sorted_hours = sorted(h["hour_distribution"].items(), key=lambda x: -x[1])
        h["peak_hours"] = [int(hr) for hr, _ in sorted_hours[:3]]

        # Economic impact derived from traffic-engineering congestion metrics
        # PCU impacted × 4 peak hours × ₹150/hr/vehicle × avg delay
        vehicles_delayed = max(10, h["pcu_impacted_per_hour"])
        daily_cost = int(vehicles_delayed * TYPICAL_PEAK_HRS * 150 * AVG_DELAY_PER_VEHICLE_HR)
        h["vehicles_delayed_daily"] = vehicles_delayed
        h["daily_economic_loss"] = daily_cost
        h["weekly_economic_loss"] = daily_cost * 5
        h["monthly_economic_loss"] = daily_cost * 22

    hotspots = sorted(hotspots, key=lambda x: -x["severity"])
    n = len(hotspots)

    for rank, h in enumerate(hotspots):
        pct = rank / max(n - 1, 1)
        if pct < 0.10:
            label = "Critical"
            impact = "Severe"
            action = f"Permanent traffic marshal + tow unit at {h['police_station']}"
        elif pct < 0.25:
            label = "High"
            impact = "High"
            action = f"Deploy towing vehicle during peak hours near {h['police_station']}"
        elif pct < 0.60:
            label = "Medium"
            impact = "Moderate"
            action = f"Issue warnings and no-parking boards in {h['police_station']} jurisdiction"
        else:
            label = "Low"
            impact = "Low"
            action = f"Periodic monitoring patrol in {h['police_station']} area"

        h["severity_label"] = label
        h["congestion_impact"] = impact
        h["recommended_action"] = action

    return hotspots


def generate_patrol_schedule(hotspots):
    """Generate a ranked patrol schedule with timing recommendations."""
    schedule = []
    seen = set()

    for h in hotspots[:25]:
        for peak_hr in h["peak_hours"]:
            key = (h["zone_id"], peak_hr)
            if key in seen:
                continue
            seen.add(key)

            # Recommend deployment 30 min before peak
            deploy_hr = (peak_hr - 1) % 24
            deploy_time = f"{deploy_hr:02d}:30"

            sev_lbl = h.get("severity_label", "Low")
            if sev_lbl == "Critical":
                priority = "CRITICAL"
                action = "Immediate deployment of tow truck + 2 officers"
            elif sev_lbl == "High":
                priority = "HIGH"
                action = "Deploy 1 officer + warning pad"
            else:
                priority = "MEDIUM"
                action = "Periodic patrol swing"

            schedule.append({
                "zone_id": h["zone_id"],
                "location": h["police_station"],
                "location_hint": h["location_hint"],
                "lat": h["lat"],
                "lng": h["lng"],
                "deploy_time": deploy_time,
                "peak_hour": peak_hr,
                "severity": h["severity"],
                "severity_label": h["severity_label"],
                "priority": priority,
                "action": action,
                "vehicles_delayed": h["vehicles_delayed_daily"],
                "estimated_savings": int(h["daily_economic_loss"] * 0.6),
                "display": f"Deploy at {h['police_station']} by {deploy_time}",
            })

    schedule.sort(key=lambda x: (-x["severity"], x["peak_hour"]))
    return schedule


def compute_analytics(df: pd.DataFrame, hotspots: list):
    """Aggregate analytics for charts and KPI cards."""

    # Weekly trend
    df["week_label"] = df["created_at_ist"].dt.strftime("%Y-W%U")
    weekly = (
        df.groupby("week_label")
        .size()
        .reset_index(name="count")
        .sort_values("week_label")
    )
    weekly_trend = weekly.to_dict("records")

    # Violation type breakdown
    all_v = []
    for vs in df["violations"]:
        all_v.extend(vs)
    type_counts = Counter(all_v).most_common(10)
    violation_types = [{"type": t, "count": c} for t, c in type_counts]

    # Hourly distribution
    hour_dist = {int(h): int(c) for h, c in df["hour"].value_counts().sort_index().items()}

    # Day of week distribution — iterate all 7 days so zeros aren't missing
    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    dow_counts = df["day_of_week"].value_counts()
    dow_dist = [
        {"day": days[d], "count": int(dow_counts.get(d, 0))}
        for d in range(7)
    ]

    # Top 10 zones for bar chart
    top10 = [
        {
            "name": h["police_station"],
            "count": h["count"],
            "severity": h["severity"],
            "loss": h["weekly_economic_loss"],
        }
        for h in hotspots[:10]
    ]

    # Area-type breakdown (metro spillover / commercial / event / residential)
    area_counter = Counter(h.get("area_type", "Residential / Mixed") for h in hotspots)
    area_breakdown = [{"type": t, "count": c} for t, c in area_counter.most_common()]

    # Totals
    total_weekly_loss = sum(h["weekly_economic_loss"] for h in hotspots)
    total_monthly_loss = sum(h["monthly_economic_loss"] for h in hotspots)

    # Enforcement efficiency baseline vs optimized
    top_zone_violations = sum(h["count"] for h in hotspots[:20])
    efficiency_baseline = round(
        (top_zone_violations / max(len(df), 1)) * 100, 1
    )

    return {
        "total_violations": len(df),
        "total_hotspots": len(hotspots),
        "area_breakdown": area_breakdown,
        "weekly_trend": weekly_trend,
        "violation_types": violation_types,
        "hour_distribution": hour_dist,
        "dow_distribution": dow_dist,
        "top10_zones": top10,
        "total_weekly_loss": total_weekly_loss,
        "total_monthly_loss": total_monthly_loss,
        "efficiency_baseline": efficiency_baseline,
        "efficiency_optimized": round(min(95, efficiency_baseline * 1.45), 1),
        "vehicle_types": {
            str(k): int(v)
            for k, v in df["vehicle_type"].value_counts().head(8).items()
        },
    }


def run_full_pipeline():
    """Entry point — loads data, runs ML, returns all results."""
    print("[pipeline] Loading and filtering data...")
    df = load_and_process()
    print(f"[pipeline] {len(df):,} parking violations found")

    print("[pipeline] Running spatial clustering...")
    df, active_cells = run_clustering(df)

    print("[pipeline] Computing hotspot severity scores...")
    hotspots = compute_hotspots(df, active_cells)
    print(f"[pipeline] {len(hotspots)} hotspot zones identified")

    print("[pipeline] Tagging zones with POI / area type...")
    hotspots = tag_hotspots_with_poi(hotspots)
    metro = sum(1 for h in hotspots if h["area_type"] == "Metro Spillover")
    comm = sum(1 for h in hotspots if h["area_type"] == "Commercial Area")
    evt = sum(1 for h in hotspots if h["area_type"] == "Event Venue")
    print(f"[pipeline]   metro={metro}  commercial={comm}  event={evt}")

    print("[pipeline] Training demand-forecasting model...")
    model, model_meta, zone_volume = train_demand_model(df)
    print(f"[pipeline]   RandomForest R²={model_meta['r2']}  MAE={model_meta['mae']}")

    print("[pipeline] Detecting surge anomalies (model residuals)...")
    hotspots = compute_anomalies(df, model, zone_volume, hotspots)
    n_anom = sum(1 for h in hotspots if h["anomaly_flag"])
    print(f"[pipeline]   {n_anom} zones flagged as anomalous")

    events = event_zones_overlay(hotspots)

    print("[pipeline] Generating patrol schedule...")
    schedule = generate_patrol_schedule(hotspots)

    print("[pipeline] Computing analytics...")
    analytics = compute_analytics(df, hotspots)

    print("[pipeline] Done.")
    return {
        "df": df,
        "hotspots": hotspots,
        "schedule": schedule,
        "analytics": analytics,
        "model": model,
        "model_meta": model_meta,
        "zone_volume": zone_volume,
        "events": events,
    }
