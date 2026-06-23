# Vismap — Parking Intelligence Dashboard

## Project context

Hackathon submission for **Vismap by Flipkart**. Solves "Poor Visibility on Parking-Induced Congestion" in Bengaluru using real police violation data (298,450 records, Nov 2023–Apr 2024).

Dataset file: `jan to may police violation_anonymized791b166.csv` — must sit at the repo root. Never commit it.

---

## Architecture

```
Flipkart_Hackathon/
├── backend/
│   ├── pipeline.py       # All ML: loading, DBSCAN, scoring, congestion model
│   ├── main.py           # FastAPI: lifespan cache, 16 endpoints, SSE, security
│   ├── mapmyindia.py     # Mappls OAuth2 + route_adv dual-axis BPR measurement
│   └── config.py         # stdlib .env loader
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # Routes: Landing / Login / /admin / /dashboard/*
│   │   ├── Dashboard.jsx            # Shell: 4-tab nav, KPI header, IST clock, profile
│   │   ├── api.js                   # Fetch helpers + styling utilities
│   │   ├── context/
│   │   │   ├── AuthContext.jsx      # Login / officer management (localStorage)
│   │   │   └── ThemeContext.jsx     # Dark / light theme toggle
│   │   ├── pages/
│   │   │   ├── Landing.jsx          # Public landing (inline styles, editorial design)
│   │   │   ├── Login.jsx            # Police officer + admin login form
│   │   │   ├── AdminPanel.jsx       # Officer CRUD management
│   │   │   ├── CommandView.jsx      # Map + heatmap + hotspot panel (most complex)
│   │   │   ├── LiveTraffic.jsx      # /live tab: Mappls heatmap + parking jam detection
│   │   │   ├── Analytics.jsx        # Charts: LOS, capacity, trends
│   │   │   └── Enforcement.jsx      # Patrol mission cards
│   │   └── components/
│   │       ├── StatCard.jsx
│   │       ├── SeverityBadge.jsx
│   │       ├── LoadingSpinner.jsx
│   │       └── HeatmapLayer.jsx
│   ├── vite.config.js               # /api proxy → localhost:8000, timeout:0 for SSE
│   └── package.json
├── start.sh              # Launches both servers (waits for /health)
├── make_ppt.py           # Generates Vismap_Pitch.pptx (python-pptx)
├── presentation.html     # Self-contained pitch deck
└── CLAUDE.md
```

---

## Route structure (frontend)

```
/                       → Landing (public)
/login                  → Login form (GuestOnly — redirects if logged in)
/admin                  → AdminPanel (RequireAdmin)
/dashboard              → CommandView (RequireAuth)
/dashboard/live         → LiveTraffic
/dashboard/enforcement  → Enforcement
/dashboard/analytics    → Analytics
/live /enforcement /analytics → legacy redirects → /dashboard/*
```

Default admin: `admin@vismap.in` / `admin123`
Officers login with: email + Police ID as password
Auth persisted in localStorage under `vismap_user` / `vismap_officers`.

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

### Public pipeline functions
- `run_full_pipeline()` — entry point, returns cache dict
- `generate_model_predictions(model, hotspots, zone_volume, current_hour, current_dow, horizon, top_n)` — RF surge forecast for top zones
- `zone_hourly_forecast(model, zone_id, zone_volume, current_hour, current_dow, horizon=6)` — per-hour RF predictions for a single zone (current + next 6 hrs); used by `/zone-live-detail`

---

## API endpoints (main.py)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/health` | Returns hotspot count + violation count + model R² |
| GET | `/hotspots?limit=N` | All zones sorted by severity; `limit` capped 1–200 |
| GET | `/hotspots/{zone_id}` | Single zone detail |
| GET | `/zone-live-detail/{zone_id}` | Live V/C history + per-hour RF forecast for one zone |
| GET | `/heatmap?hour=-1&sample=8000` | Violation density; hour validated −1 to 23; sample 100–15000 |
| GET | `/congestion-heatmap?sample=8000` | Congestion-weighted heatmap; sample 100–15000 |
| GET | `/enforcement-plan` | Patrol schedule with `is_upcoming`/`is_active` flags |
| GET | `/analytics` | Aggregated charts data |
| GET | `/predictions` | RandomForest next-surge per zone, 6-hr horizon |
| GET | `/model-info` | Trained model metadata: R², MAE, feature importances |
| GET | `/event-zones` | Event venues + spillover risk |
| GET | `/anomalies` | Zones whose violations spike far above AI forecast |
| GET | `/summary` | KPI counts for dashboard header |
| GET | `/live-congestion` | REST fallback: Mappls V/C history top-10 zones, rolling 2-hr |
| GET | `/live-stream` | SSE — browser subscribes once, receives push after each poll; heartbeat 30s |
| GET | `/validate-congestion?limit=8` | On-demand ground-truth validation; rate-limited 1/30s |

### Pipeline return contract
`run_full_pipeline()` returns a **dict** with keys: `df`, `hotspots`, `schedule`, `analytics`, `model`, `model_meta`, `zone_volume`, `events`. `main.py` does `_cache.update(result)`. If you add a pipeline output, add it to this dict.

---

## Security (main.py)

All fixes are applied. Do not revert them.

| Issue | Fix |
|---|---|
| CORS wildcard | `allow_origins=_ALLOWED_ORIGINS` (env var, default localhost only) |
| Unbounded `limit`/`sample`/`hour` params | `Query(ge=..., le=...)` on all numeric params |
| `/validate-congestion` triggers N Mappls calls | `Query(ge=1, le=8)` + 30s rate-limit (HTTP 429) |
| Stack traces in 500 responses | `@app.exception_handler(Exception)` returns generic message |
| Secrets in source | All credentials in gitignored `.env` files only |
| Allow-methods wildcard | `allow_methods=["GET"]` — API is read-only |
| Deprecated `get_event_loop()` in Python 3.10+ | Changed to `asyncio.get_running_loop()` inside lifespan |

To allow additional frontend origins add `ALLOWED_ORIGINS=http://yourdomain.com` to `backend/.env`.

---

## Predictive model (pipeline.py → train_demand_model)

- **RandomForestRegressor** predicting violations per `(zone, day-of-week, hour)` slot.
- Training grid completed (all zone×7×24 combos, empty slots = 0) so the model learns true zeros.
- Features: `zone_volume`, `hour`, `hour_sin`, `hour_cos`, `day_of_week`, `is_weekend`.
- Current accuracy: **R² ≈ 0.92, MAE ≈ 3.6**.
- `generate_model_predictions()` forecasts the next 6 hours per zone and normalises load against each zone's own daily peak → `risk_probability` 0–1.
- `zone_hourly_forecast()` returns the current hour + next 6 hours for a single zone, powering the ZoneMapModal ForecastStrip.

## POI / area-type tagging (pipeline.py → tag_hotspots_with_poi)

- Static landmark tables: `METRO_STATIONS`, `COMMERCIAL_HUBS`, `EVENT_VENUES` (approximate Bengaluru coords).
- Each zone tagged with `area_type` ∈ {Metro Spillover, Commercial Area, Event Venue, Residential / Mixed} by nearest landmark within `POI_RADIUS_M` (700 m). Priority: event > metro > commercial.
- Adds per-zone: `area_type`, `poi_name`, `poi_distance_m`, `near_metro`, `near_event`, `nearest_metro`.

## Road context (pipeline.py → compute_hotspots)

- `road_context` ∈ {Intersection / Signal, Arterial / Main Road, Mid-block Street}.
- `intersection_share` ≥ 0.15 → Intersection; `mainroad_share` ≥ 0.30 → Arterial; else Mid-block.
- Intersections are rare in this data (~2 zones) — accurate, not a tuning bug.

## Anomaly detection (pipeline.py → compute_anomalies)

- RandomForest residuals, top decile z-score AND `excess ≥ 15` → flagged.
- Yields ~9 anomaly zones. Do not lower the cutoff.

---

## Mappls (MapmyIndia) ground-truth integration

### Credentials
- `backend/.env` → `MAPPLS_CLIENT_ID`, `MAPPLS_CLIENT_SECRET`, `MAPPLS_MAP_KEY`
- `frontend/.env` → `VITE_MAPPLS_MAP_KEY`
- Never in source code.

### Two credential types
- *Map SDK key* → frontend traffic tile overlay (`MapplsTrafficLayer`). Referer-locked. 412 from server-side curl.
- *OAuth client_id+secret* → backend `route_adv` API (BPR measurement + validation).

### BPR dual-axis measurement (`mapmyindia.py`)
`_route_segment()` makes one `route_adv` call and returns `(delay_ratio, dist_m, dur_s)`.

`live_congestion_at()` calls `_route_segment` **twice** — N-S (600m south → 600m north) and E-W (600m west → 600m east) — then takes the **worst direction** (max delay ratio). This catches parking that blocks whichever approach it sits on regardless of road orientation.

BPR inversion formula:
```
t/t₀ = 1 + 0.15 × (V/C)⁴
V/C  = ((t_live / t_freeflow − 1) / 0.15) ^ 0.25
```

Returns: `bpr_vc_ratio`, `measured_flow_pcu_hr`, `mean_delay_s`, `person_hours_lost_hr`, `direction` ("N-S"/"E-W").

### Background live-congestion polling (`main.py`)

A daemon thread (`live-poll`) starts 15s after server boot and polls top-10 hotspot zones every **60 seconds** via `mapmyindia.live_congestion_at()`. Readings stored in `_live_cache: dict[int, deque]` with `maxlen=120` (rolling 2-hour history at 1-min intervals). Protected by `threading.Lock()`.

SSE clients are registered in `_sse_clients: list[asyncio.Queue]`. After each poll, `_notify_sse_clients()` pushes the payload to all connected browser tabs via `_event_loop.call_soon_threadsafe(q.put_nowait, payload)`.

`GET /live-congestion` = REST fallback (CommandView polls this every 5 min).
`GET /live-stream` = SSE endpoint (LiveTraffic.jsx subscribes). Heartbeat every 30s.

### `/validate-congestion` (on-demand, rate-limited)
- Hits Mappls for N zones sequentially (~1s each)
- Rate-limited to 1 request per 30 seconds via `_validate_last_ts`
- Returns confirmation rate + correlation + BPR metrics

---

## Live Traffic tab (`LiveTraffic.jsx`, route `/dashboard/live`)

Dedicated tab for Mappls live traffic data:

- **Mappls traffic tile heatmap** — `traffic_tiles/{z}/{x}/{y}.png` overlay, color-coded road segments
- **Live V/C circles** — 210m radius circles colored by BPR-derived V/C (green/yellow/orange/red)
- **Parking Jam detection** — cross-references historical parking severity with live V/C:

| Status | Condition |
|---|---|
| 🅿 SEVERE JAM | V/C ≥ 0.7 AND severity ≥ 65 |
| 🅿 JAM | V/C ≥ 0.5 AND severity ≥ 45 |
| 🅿 BUILDING | V/C ≥ 0.35 |

Jam markers: `L.divIcon` badge with pulsing rings, downward chevron pointer.
Sidebar has two tabs: **Live Zones** (V/C bars + sparklines) and **Parking Jams** (jam cards with severity + capacity blocked %).

**ZoneMapModal** (opens on zone/jam click) — 3 tabs:
- **Live Traffic** — `MapplsTrafficMiniMap`: Leaflet MapContainer zoom 17 with traffic tile overlay, jam aura circle, V/C badge
- **Satellite** — `MapplsSatelliteImage`: Mappls `still_image` API at zoom 17 (ssf=1)
- **Zone Map** — overview MapContainer zoom 15

**ForecastStrip** renders between media area and stats: LIVE V/C bar (Mappls) + 6 RF hourly predictions (color-coded). Data from `/zone-live-detail/{zone_id}`.

SSE preferred; falls back to REST polling every 60s.

### Key frontend fix
`FlyTo` uses `[center[0], center[1]]` (primitive values) as useEffect deps, not the array reference — prevents map snapping back to center when `detail` state updates. `center` in `ZoneMapModal` is memoized with `useMemo`.

---

## CommandView (`CommandView.jsx`, route `/dashboard`)

The main command view. Key features:
- **Two heatmap modes**: Violations (hour-filterable) + Congestion (vehicle_weight × mult weighted)
- **Live V/C circles**: 220m circles from `/live-congestion` REST (polls every 5min)
- **Map marker live dot**: Small colored dot on each top-10 marker when Mappls data available
- **Sparkline + LiveMonitor panel** in sidebar showing 2-hr V/C history per zone
- **Validation card** on demand (Tier 1 confirmation + Tier 2 BPR measured flow)
- **Predictions footer**: next surge bars from RandomForest model

Map tile: CARTO Voyager (`rastertiles/voyager`) for readable place-name labels.

---

## Frontend notes

- All heatmap rendering uses `leaflet.heat` via a `HeatLayer` component with `useMap()` — keep heat layer logic inside `<MapContainer>` children only.
- `DivIcon` markers built via `makeMarkerIcon(label, rank, isAnomaly, liveVc)` in CommandView.jsx.
- `makeJamIcon(status)` in LiveTraffic.jsx — JAM badge marker with pulsing rings.
- Auto-refresh: CommandView polls `/live-congestion` every 5min; `/summary` every 60s; LiveTraffic uses SSE.
- Dark Leaflet theme overrides are in `index.css` — do not put them in component files.
- `vite.config.js` proxies `/api/*` → `localhost:8000` with `timeout: 0` to support SSE.

---

## What Makes Us Stand Out

1. **BPR in engineering units** — We invert the Bureau of Public Roads formula on live Mappls probe-vehicle travel times to derive actual PCU/hr — not an arbitrary score.
2. **Dual-source jam proof** — A jam is flagged only when historical parking severity AND live Mappls V/C agree simultaneously. One source alone is insufficient.
3. **N-S + E-W dual axis** — Mappls queried in two perpendicular directions per zone; worst direction wins. A single axis misses parking that blocks the perpendicular approach.
4. **Real traffic-engineering citations** — HCM LOS grades, 1,800 PCU/hr Bengaluru capacity, BPR 1964 volume-delay. Not invented scores.
5. **Live 2-hr rolling history** — Daemon thread polls every 60s, stores sparkline data in `deque(maxlen=120)` — sparklines are real, not decorative.
6. **Residual-based anomaly detection** — Anomaly zones are where reality deviates from the AI forecast (RF residual z-score ≥ 90th percentile AND excess ≥ 15), not just highest-severity zones.
7. **Per-zone hourly forecast in modal** — Clicking any live zone shows 7-bar forecast strip (current + 6 hours) from RandomForest, next to the Mappls live reading.
8. **Role-based auth system** — Admin creates officer accounts; officers log in with Police ID; dashboard shows role-appropriate views.

---

## What NOT to do

- Do not add `random.random()` or fake/mock data anywhere. Every metric must trace back to the CSV.
- Do not run the ML pipeline inside an API request handler — results come from `_cache` only.
- Do not change DBSCAN parameters without re-validating the zone count (currently 87 zones).
- Do not change the severity percentile thresholds (10/25/60) — they produce 9/13/30/35 zones.
- Do not revert security fixes (CORS origins, Query bounds, rate limit, error handler, get_running_loop).
- Do not add `console.log` in production frontend code.
- Do not store the CSV in git — it is 298k rows and contains anonymised police data.
- Do not commit `.env` files.
- Do not revert the `FlyTo` center dependency fix.
