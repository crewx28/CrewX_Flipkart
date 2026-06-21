# Gridlock 2.0 — AI Parking Intelligence Dashboard

> Flipkart Hackathon submission · Problem: *Poor Visibility on Parking-Induced Congestion in Bengaluru*

---

## Problem Statement

Bengaluru's traffic police issue hundreds of parking violation fines daily, but enforcement is **reactive** — officers patrol randomly and have no visibility into where illegal parking is actively causing congestion right now, or where it is predicted to spike next. This causes:

- High-severity choke points going unattended during peak hours
- Patrol resources spread thin with no priority ranking
- No data-driven estimate of the economic cost to commuters

---

## Solution

A real-time AI command dashboard that turns 298,450 raw police violation records into **actionable enforcement intelligence** — showing where congestion is worst, quantifying its traffic impact, and generating a ranked patrol plan for the day.

---

## Screenshots

| Live Command View | Enforcement Planner | Analytics |
|---|---|---|
| Dual-layer map (violation density + congestion impact), numbered hotspot markers with pulse rings, LOS grade per zone | Ranked patrol missions with deploy times, congestion metrics, and acknowledge workflow | LOS grade distribution, capacity reduction by zone, weekly trends |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Tailwind CSS v3, Leaflet.js + react-leaflet, leaflet.heat, Recharts |
| Backend | FastAPI (Python 3.12), Uvicorn |
| ML | Scikit-learn (DBSCAN, BallTree), Pandas, NumPy |
| Data | 298,450 Bengaluru police parking violation records (Nov 2023–Apr 2024) |

---

## Quick Start

**Prerequisites:** Python 3.10+, Node.js 18+, the dataset CSV at repo root.

```bash
# Clone and place dataset
git clone <repo>
# Copy "jan to may police violation_anonymized791b166.csv" to Flipkart_Hackathon/

# Start everything with one command
bash start.sh
```

The script installs Python and Node dependencies, waits for the backend ML pipeline to finish (~30s), then opens the frontend.

| Service | URL |
|---|---|
| Dashboard | http://localhost:5173 |
| API | http://localhost:8000 |
| API Docs (Swagger) | http://localhost:8000/docs |

### Manual start (two terminals)

```bash
# Terminal 1 — Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8000

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

---

## How It Works

### 1. Data Pipeline (pipeline.py)

Runs once at server startup; results cached in memory for all requests.

```
298,450 raw records
    ↓ Filter: parking violations only
    ↓ IST timezone conversion (UTC+5:30) → real peak hours visible
    ↓ DBSCAN spatial clustering (eps=400m, min_samples=15, Haversine)
         → 87 hotspot zones across Bengaluru
    ↓ BallTree nearest-neighbour → assign all violations to nearest zone
    ↓ Per-zone severity scoring (log-normalised)
    ↓ Traffic-engineering congestion model (HCM-proxy)
    ↓ Percentile-based severity labels
```

### 2. Spatial Clustering

DBSCAN with Haversine distance groups violations at road-level granularity:
- 40,000 sampled points for efficient clustering
- eps = 400 m → catches violations on the same road segment
- BallTree propagates zone IDs back to all 298k records (max cutoff: 800 m)
- Result: **87 distinct hotspot zones**

### 3. Severity Scoring

```
Severity (0–100) = log_normalised_frequency × 60
                 + peak_hour_ratio × 25
                 + avg_vehicle_weight × 15
```

Percentile labels assigned after ranking all zones:
- **Critical** — top 10% → 9 zones
- **High** — 10–25% → 13 zones
- **Medium** — 25–60% → 30 zones
- **Low** — bottom 40% → 35 zones

### 4. Congestion Impact Model (HCM-Proxy)

Each violation type gets a congestion multiplier based on its real-world impact on carriageway capacity:

| Violation Type | Multiplier |
|---|---|
| Double Parking | 3.0 — full lane blocked |
| Near Traffic Light / Zebra Cross | 2.8 — queue spillback at signal |
| Near Road Crossing | 2.5 — sight-line conflict |
| Opposite Another Parked Vehicle | 2.2 — effective single-lane choke |
| Main Road | 2.0 — arterial capacity loss |
| Near Bus Stop / School / Hospital | 1.8 |
| Wrong Parking | 1.2 |
| No Parking | 1.0 — baseline |

Per-zone metrics derived from multipliers:

```
capacity_reduction_pct = min(75%, 15% + (avg_multiplier − 1) × 28)
PCU/hr impacted        = 1,800 × capacity_reduction_pct
Person-hours lost/day  = PCU/hr × 4 peak hrs × 1.3 occupancy × 0.25 delay
LOS grade              = F(≥55%) / E(≥42%) / D(≥30%) / C(≥18%) / B(≥8%) / A
Daily economic loss    = PCU/hr × 4 × ₹150/hr × 0.25 delay
```

### 5. Predictive Demand Model (genuine ML forecasting)

A **RandomForest regressor** is trained to predict the expected number of violations for any `(zone, day-of-week, hour)` slot — turning historical patterns into a real forecast:

- Training grid completed across all zone × 7 days × 24 hours (empty slots = 0)
- Features: zone volume, hour (+ cyclic sin/cos encoding), day-of-week, weekend flag
- **Accuracy: R² ≈ 0.92, MAE ≈ 3.6** on a held-out test split
- At runtime, forecasts the next 6 hours per zone and outputs a `risk_probability` (each zone's predicted load normalised against its own daily peak)

This is what makes the "Next Surge" alerts AI-driven rather than a lookup of historical peaks.

### 6. POI Geo-Tagging (why a zone chokes)

Every hotspot is matched against static landmark tables (metro stations, commercial hubs, event venues) within 700 m and tagged with an **area type**:

| Area Type | Meaning |
|---|---|
| Metro Spillover | Parking overflow around a Namma Metro station |
| Commercial Area | Demand from a retail/market hub |
| Event Venue | Near a stadium / concert ground / exhibition space |
| Residential / Mixed | No major attractor nearby |

This directly addresses the problem statement's call-out of spillover "near commercial areas, metro stations, and events".

### 7. Road-Context Classification

Each zone is classified by its violation-type mix into where on the network it chokes traffic — **Intersection / Signal**, **Arterial / Main Road**, or **Mid-block Street** — directly addressing the problem statement's mention of choked *intersections*.

### 8. AI Anomaly Detection

Using the RandomForest's residuals (actual − predicted per slot), the system flags the **top ~10% of zones that spike far above their own forecast** — e.g. *"Hulimavu: unexpected spike Wed 06:00, 97 violations above AI forecast"*. These are surfaced as a fuchsia **Anomaly Watch** list, map rings, and a header KPI, helping enforcement catch irregular surges a static average would miss.

### 9. Ground-Truth Validation (Mappls / MapmyIndia live traffic)

The dashboard validates its AI hotspots against **real-time traffic** from the Mappls API:

- **Live-traffic tile overlay** — toggle real Mappls traffic onto the map and visually confirm our hotspots sit on congested roads
- **Numeric validation** (`Validate vs Live Traffic` button) — for the top zones, routes a segment across each hotspot with live traffic and reports a **confirmation rate** (% of AI hotspots Mappls also shows as congested) and **mean live congestion**

In live testing, **~80% of AI-flagged hotspots were confirmed congested by Mappls**, averaging ~52% live congestion — independent, real-world proof the model targets genuine chokepoints. (Our metric is *parking-attributable* congestion; Mappls reports *total* congestion, so the system validates by confirmation + correlation, not absolute equality.)

> Requires Mappls OAuth `client_id`+`client_secret` in `backend/.env` (numeric validation) and/or a Map SDK key in `frontend/.env` (tile overlay). Both files are gitignored — no secrets in source.

---

## Dashboard Screens

### Screen 1 — Live Command View

- **Dual-layer heatmap:** toggle between violation density (green→red) and congestion impact (purple→red, weighted by vehicle PCU × location multiplier)
- **Numbered markers:** top 10 zones have glowing numbered badges; Critical/High zones have animated pulse rings
- **Congestion circles:** dashed radius overlay per zone, proportional to `congestion_radius_m` (300–635 m range)
- **Hotspot detail panel:** click any zone to see LOS grade, capacity loss %, PCU/hr, person-hours lost, economic impact, top violation types, and vehicle breakdown
- **Alert ticker:** scrolling banner of predicted next spikes
- **Auto-refresh:** every 60 seconds

### Screen 2 — Enforcement Planner

- Patrol missions ranked by severity with deploy times (30 min before each peak hour)
- LOS grade, capacity %, and PCU/hr shown per mission
- CRITICAL / HIGH / MEDIUM priority filter tabs
- Acknowledge workflow — marking missions deployed increases the Enforcement Score
- Live comparison: 35% (reactive patrol baseline) vs AI-predicted efficiency

### Screen 3 — Analytics

- Hourly and day-of-week violation distributions
- Road capacity reduction by zone (coloured by LOS grade)
- LOS grade distribution across all 87 zones
- Weekly trend chart
- Violation type breakdown
- Vehicle type breakdown

---

## API Reference

| Endpoint | Description |
|---|---|
| `GET /health` | Pipeline status + counts |
| `GET /hotspots?limit=N` | All hotspot zones sorted by severity |
| `GET /hotspots/{zone_id}` | Single zone with full metrics |
| `GET /heatmap?hour=-1&sample=8000` | Violation density points (hour=-1 = all hours) |
| `GET /congestion-heatmap?sample=8000` | Congestion-weighted heatmap points |
| `GET /enforcement-plan` | Today's patrol schedule with timing flags |
| `GET /analytics` | Aggregated chart data (incl. area-type breakdown) |
| `GET /predictions` | **ML forecast** — next surge per zone with risk probability |
| `GET /model-info` | Trained model accuracy (R², MAE) + feature importances |
| `GET /event-zones` | Event venues + spillover-congestion risk |
| `GET /anomalies` | Zones spiking far above the AI forecast (residual-based) |
| `GET /validate-congestion` | Validates AI hotspots against Mappls live traffic (ground-truth) |
| `GET /summary` | KPI counts for dashboard header |

---

## Key Design Decisions

**Why DBSCAN over grid-based clustering?**
Grid cells create arbitrary boundaries that split violations on the same road. DBSCAN with Haversine distance naturally groups violations at road-segment level regardless of orientation.

**Why log-normalise the severity score?**
Without log normalisation, the largest cluster (5,000 violations) dominates all smaller ones, making most zones appear "Low" even if they have 500+ violations at high-congestion locations. Log normalisation preserves meaningful ranking across the full range.

**Why IST conversion matters?**
The raw CSV timestamps are UTC. Without conversion, the apparent "peak hour" was 02:30–06:30 UTC — mapping to 08:00–12:00 IST after conversion, which matches the real morning rush.

**Why multiply by congestion type, not just count?**
A single double-parked HGV blocks more capacity than 10 wrong-parked motorcycles. The composite `vehicle_weight × violation_multiplier` score captures this, making the congestion heatmap meaningfully different from the raw violation density heatmap.

---

## Project Structure

```
Flipkart_Hackathon/
├── backend/
│   ├── pipeline.py          # ML: load → cluster → score → congestion model
│   ├── main.py              # FastAPI + lifespan cache
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Shell, nav, live IST clock, KPI header
│   │   ├── api.js           # All API calls
│   │   ├── index.css        # Tailwind + Leaflet dark overrides + keyframes
│   │   ├── pages/
│   │   │   ├── CommandView.jsx   # Map, heatmap, hotspot panel
│   │   │   ├── Analytics.jsx     # Charts
│   │   │   └── Enforcement.jsx   # Patrol missions
│   │   └── components/
│   │       ├── StatCard.jsx
│   │       ├── SeverityBadge.jsx
│   │       ├── LoadingSpinner.jsx
│   │       └── HeatmapLayer.jsx
│   ├── package.json
│   └── vite.config.js
├── start.sh
├── CLAUDE.md                # Developer guide for AI assistants
└── README.md
```

---

## Data Notes

- Dataset: anonymised police challan records — no personally identifiable information
- 298,450 total records; ~230k are parking-related violations after filtering
- Geographic bounds: lat 12.7–13.4°N, lng 77.4–77.8°E (Bengaluru urban limits)
- All economic figures use published Bengaluru traffic engineering averages (₹150/hr value of time, 1,800 PCU/hr arterial capacity, 1.3 occupancy)
