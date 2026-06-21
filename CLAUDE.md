# Gridlock 2.0 — Parking Intelligence Dashboard

## Project context

Hackathon submission for **Gridlock 2.0 by Flipkart**. Solves "Poor Visibility on Parking-Induced Congestion" in Bengaluru using real police violation data (298,450 records, Nov 2023–Apr 2024).

Dataset file: `jan to may police violation_anonymized791b166.csv` — must sit at the repo root. Never commit it.

---

## Architecture

```
Flipkart_Hackathon/
├── backend/
│   ├── pipeline.py      # All ML: loading, DBSCAN clustering, scoring, congestion model
│   └── main.py          # FastAPI: lifespan cache, 8 API endpoints
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Shell: nav, KPI header, live IST clock, auto-refresh
│   │   ├── api.js               # All fetch calls (BASE_URL = localhost:8000)
│   │   ├── pages/
│   │   │   ├── CommandView.jsx  # Map + heatmap + hotspot panel (most complex)
│   │   │   ├── Analytics.jsx    # Charts: LOS, capacity, trends
│   │   │   └── Enforcement.jsx  # Patrol mission cards
│   │   └── components/
│   │       ├── StatCard.jsx
│   │       ├── SeverityBadge.jsx
│   │       ├── LoadingSpinner.jsx
│   │       └── HeatmapLayer.jsx
│   └── package.json
├── start.sh             # Launches both servers
└── CLAUDE.md
```

---

## Running locally

```bash
bash start.sh
# Backend:  http://localhost:8000
# Frontend: http://localhost:5173
# API docs: http://localhost:8000/docs
```

Backend startup takes ~30s on first run (loads 298k rows + ML pipeline). The `start.sh` script waits for `/health` before starting the frontend.

To run separately:
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Build frontend for production:
```bash
cd frontend
npm run build      # outputs to frontend/dist/
```

---

## ML pipeline (pipeline.py)

The pipeline runs **once at startup** and results are cached in memory. Do not add per-request recomputation.

Key stages:
1. **Load & filter** — keep only parking violation rows; convert timestamps to IST (UTC+5:30)
2. **DBSCAN clustering** — Haversine metric, eps=400m, min_samples=15, on 40k sampled points; then BallTree nearest-neighbour propagates zone assignments to all 298k rows (max 800m cutoff)
3. **Hotspot scoring** — log-normalised frequency (60pts) + peak-hour ratio (25pts) + vehicle weight (15pts) = severity 0–100; percentile labels: top 10% = Critical, 10–25% = High, 25–60% = Medium, rest = Low
4. **Congestion model** — per-row `congestion_mult` (max of CONGESTION_MULTIPLIERS for each violation type); per-zone `capacity_reduction_pct = min(75, 15 + (avg_mult - 1) × 28)`; LOS grade F/E/D/C/B/A on thresholds 55/42/30/18/8%
5. **Economics** — `daily_cost = PCU/hr × 4 peak hrs × ₹150/hr × 0.25 delay`

### Constants (traffic-engineering, Bengaluru urban arterials)
```python
ROAD_CAPACITY_PCU_PER_HR = 1_800
TYPICAL_PEAK_HRS         = 4
AVG_VEHICLE_OCCUPANCY    = 1.3
AVG_DELAY_PER_VEHICLE_HR = 0.25
```

### Congestion multipliers (do not change without justification)
```
DOUBLE PARKING                           3.0   # full lane blocked
PARKING NEAR TRAFFIC LIGHT / ZEBRA CROSS 2.8   # queue spillback
PARKING NEAR ROAD CROSSING               2.5
PARKING OPPOSITE ANOTHER PARKED VEHICLE  2.2   # effective 1-lane choke
PARKING IN A MAIN ROAD                   2.0
PARKING NEAR BUSTOP/SCHOOL/HOSPITAL      1.8
PARKING OTHER THAN BUS STOP              1.5
PARKING ON FOOTPATH                      1.4
WRONG PARKING                            1.2
NO PARKING                               1.0   # baseline
```

---

## API endpoints (main.py)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/health` | Returns hotspot count + violation count |
| GET | `/hotspots?limit=N` | All zones sorted by severity |
| GET | `/hotspots/{zone_id}` | Single zone detail |
| GET | `/heatmap?hour=-1&sample=8000` | Violation density heatmap points; hour=-1 = all hours |
| GET | `/congestion-heatmap?sample=8000` | Congestion-weighted heatmap (vehicle_weight × mult) |
| GET | `/enforcement-plan` | Patrol schedule with `is_upcoming`/`is_active` flags relative to `datetime.now()` |
| GET | `/analytics` | Aggregated charts data (weekly trend, violation types, hourly dist) |
| GET | `/predictions` | **ML forecast** — RandomForest predicts next surge per zone within 6 hrs, with `risk_probability` (0–1) |
| GET | `/model-info` | Trained model metadata: R², MAE, feature importances |
| GET | `/event-zones` | Event venues + spillover risk from nearby hotspots |
| GET | `/anomalies` | Zones whose real violations spike far above the AI forecast (residual z-score) |
| GET | `/summary` | KPI counts (critical, high, anomaly, weekly loss, patrol missions) |

All data is cached from the startup pipeline run. Only `/enforcement-plan` and `/predictions` use `datetime.now()` for time-relative fields.

### Pipeline return contract
`run_full_pipeline()` returns a **dict** (not a tuple) with keys: `df`, `hotspots`, `schedule`, `analytics`, `model`, `model_meta`, `zone_volume`, `events`. `main.py` does `_cache.update(result)`. If you add a pipeline output, add it to this dict.

---

## Predictive model (pipeline.py → train_demand_model)

- **RandomForestRegressor** predicting violations per `(zone, day-of-week, hour)` slot.
- Training grid is completed (all zone×7×24 combos, empty slots filled with 0) so the model learns true zeros.
- Features: `zone_volume` (target-encoded zone size), `hour`, `hour_sin`, `hour_cos`, `day_of_week`, `is_weekend`.
- Current accuracy: **R² ≈ 0.92, MAE ≈ 3.6**. `zone_volume` and `hour_sin` are the dominant features.
- `generate_model_predictions()` forecasts the next 6 hours per zone and normalises each zone's predicted load against its own daily peak to produce `risk_probability`.

## POI / area-type tagging (pipeline.py → tag_hotspots_with_poi)

- Static landmark tables: `METRO_STATIONS`, `COMMERCIAL_HUBS`, `EVENT_VENUES` (approximate Bengaluru coords).
- Each zone is tagged with `area_type` ∈ {Metro Spillover, Commercial Area, Event Venue, Residential / Mixed} by nearest landmark within `POI_RADIUS_M` (700 m). Priority on ties: event > metro > commercial.
- Adds per-zone: `area_type`, `poi_name`, `poi_distance_m`, `near_metro`, `near_event`, `nearest_metro`.
- Directly answers the problem statement's "spillover near metro stations, commercial areas, and events".

## Road context (pipeline.py → compute_hotspots)

- Each zone is classified by its violation-type mix into `road_context` ∈ {Intersection / Signal, Arterial / Main Road, Mid-block Street}.
- `intersection_share` ≥ 0.15 → Intersection; else `mainroad_share` ≥ 0.30 → Arterial; else Mid-block.
- Intersections are genuinely rare in this data (only ~2 zones dominated by signal/crossing violations) — that is accurate, not a tuning bug. Do not lower the threshold to manufacture more.

## Anomaly detection (pipeline.py → compute_anomalies)

- Uses **RandomForest residuals**: per `(zone, dow, hour)` slot, `resid = actual − predicted`; takes each zone's peak residual z-score.
- IMPORTANT: residuals are right-skewed so almost every zone's peak is several σ above its own mean — a fixed z-cutoff flags everything. Anomalies are therefore the **top decile across all zones** (relative cutoff = 90th percentile of z) AND `excess ≥ 15`. This yields ~9 zones. If you change the cutoff, re-check the flagged count stays a small watch-list, not most zones.
- Adds per-zone: `anomaly_flag`, `anomaly_score` (z), `anomaly_excess`, `anomaly_slot`, `anomaly_desc`.

---

## Frontend notes

- All heatmap rendering uses `leaflet.heat` via a `HeatLayer` component that calls `useMap()` — keep heat layer logic inside `<MapContainer>` children only.
- `DivIcon` markers are built via `makeMarkerIcon(label, rank)` in CommandView.jsx — pulse-ring animation is injected as inline HTML (CSS class `pulse-ring` is defined in index.css).
- Auto-refresh: CommandView polls every 60s; App.jsx polls `/summary` every 60s independently.
- Severity colour helper lives in `api.js → severityColor(label)`.
- Dark Leaflet theme overrides are in `index.css` — do not put them in component files.

---

## Mappls (MapmyIndia) ground-truth integration

- **Secrets live in gitignored `.env` files**, never in source: `backend/.env` (`MAPPLS_CLIENT_ID/SECRET/MAP_KEY`) and `frontend/.env` (`VITE_MAPPLS_MAP_KEY`). [backend/config.py](backend/config.py) loads the backend one with `os.environ.setdefault` (real env vars win).
- **Two modes, by credential type:**
  - *Map SDK key* (`VITE_MAPPLS_MAP_KEY`) → frontend live-traffic **tile overlay** (`MapplsTrafficLayer` in CommandView). Map SDK keys are **referer-locked**: they 412 from server-side curl and only render in a browser from a domain registered in the Mappls console (e.g. `http://localhost:5173`). The traffic-tile product must also be enabled on the key.
  - *OAuth `client_id`+`client_secret`* → backend validation ([backend/mapmyindia.py](backend/mapmyindia.py), `/validate-congestion`): routes a ~1.2 km segment across each hotspot via `route_adv`, derives live congestion % from traffic-aware travel time vs free-flow (40 km/h ref), and reports a **confirmation rate** + **correlation**. VERIFIED WORKING: OAuth token + `route_adv` (returns `routes[0].distance`/`.duration`) tested live; ~80% of AI hotspots confirm as congested, mean ~52% live congestion.
- **Validation framing matters**: our `capacity_reduction_pct` is *parking-attributable* congestion; Mappls live % is *total* congestion. Do NOT compare them for absolute equality (that's apples-to-oranges and looks like the model is wrong). Validate via (1) confirmation = Mappls shows real congestion at our zones, (2) correlation of ranking. The endpoint already does this.
- `/validate-congestion` makes N sequential live API calls (~1s each) — it's an **on-demand button** in the UI, never auto-polled.
- Everything degrades gracefully — missing creds return `credentials_required`; the dashboard always works offline.

## What NOT to do

- Do not add `random.random()` or fake/mock data anywhere. Every metric must trace back to the CSV.
- Do not run the ML pipeline inside an API request handler — results come from `_cache` only.
- Do not change DBSCAN parameters without re-validating the zone count (currently 87 zones).
- Do not change the severity percentile thresholds (10/25/60) — they produce 9 Critical / 13 High / 30 Medium / 35 Low zones.
- Do not add `console.log` in production frontend code.
- Do not store the CSV in git — it is 298k rows and contains anonymised police data.
