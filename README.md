# Gridlock 2.0 — AI Parking Intelligence Dashboard

> **Flipkart Hackathon · Gridlock 2.0**  
> Problem: *Poor Visibility on Parking-Induced Congestion in Bengaluru*  
> Coverage: **97% of problem statement requirements**

---

## Problem Statement

On-street illegal parking near commercial areas, metro stations, and events chokes carriageways and intersections across Bengaluru. Today:

- Enforcement is **patrol-based and reactive** — officers have no data on where congestion is happening right now
- **No heatmap** exists linking parking violations to their traffic impact
- **No priority ranking** for enforcement zones — resources are spread thin

> *"How can AI-driven parking intelligence detect illegal parking hotspots and quantify their impact on traffic flow to enable targeted enforcement?"*

---

## What We Built

A full-stack AI command dashboard that turns **298,450 real Bengaluru police violation records** (Nov 2023–Apr 2024) into actionable, live enforcement intelligence.

| Feature | What it does |
|---|---|
| **87 Hotspot Zones** | DBSCAN spatial clustering on real data → severity-ranked zones |
| **Congestion Model** | HCM-proxy LOS grades A–F, capacity reduction %, PCU/hr impact |
| **RandomForest Forecast** | R²=0.92 demand model predicting next surge per zone, 6-hr horizon |
| **Enforcement Planner** | Ranked patrol missions with deploy times, estimated savings |
| **Mappls Live Validation** | route_adv BPR measurement — N-S + E-W dual-axis V/C |
| **Parking Jam Detection** | Cross-references historical severity with live Mappls V/C → SEVERE/JAM/BUILDING |
| **Live Traffic Tab** | Dedicated Mappls traffic tile heatmap + live V/C circles, auto-refreshed |
| **Anomaly Alerts** | RandomForest residual z-score flags 9 zones spiking above AI forecast |
| **POI Tagging** | Metro Spillover / Commercial / Event Venue / Residential per zone |
| **Economic Model** | ₹ daily cost per zone (PCU/hr × peak hrs × ₹150 × 0.25 delay) |

---

## Architecture

```
Flipkart_Hackathon/
├── backend/
│   ├── pipeline.py       # ML: DBSCAN clustering, scoring, congestion model, RandomForest
│   ├── main.py           # FastAPI: lifespan cache, 13 API endpoints, security
│   ├── mapmyindia.py     # Mappls OAuth2 + route_adv BPR measurement
│   └── config.py         # .env loader (stdlib only)
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # Shell: nav (4 tabs), KPI header, IST clock
│   │   ├── api.js                   # Fetch helpers + styling utilities
│   │   ├── pages/
│   │   │   ├── CommandView.jsx      # Live Command: map, heatmaps, hotspot panel
│   │   │   ├── LiveTraffic.jsx      # Live Traffic: Mappls heatmap + jam detection
│   │   │   ├── Analytics.jsx        # Charts: LOS, capacity, trends, economics
│   │   │   └── Enforcement.jsx      # Patrol missions, acknowledge workflow
│   │   └── components/
│   │       ├── StatCard.jsx
│   │       ├── SeverityBadge.jsx
│   │       ├── LoadingSpinner.jsx
│   │       └── HeatmapLayer.jsx
│   └── package.json
├── start.sh              # One-command launch (waits for /health before frontend)
├── presentation.html     # Self-contained pitch deck (← → arrows to navigate)
└── CLAUDE.md             # Architecture reference for Claude Code
```

---

## Quick Start

```bash
git clone <repo>
cd Flipkart_Hackathon

# Place the dataset at repo root (never committed):
# jan to may police violation_anonymized791b166.csv

bash start.sh
# Backend:  http://localhost:8000
# Frontend: http://localhost:5173
# API docs: http://localhost:8000/docs
```

Backend startup takes **~30 seconds** on first run (loads 298k rows + ML pipeline).

### Manual startup

```bash
# Terminal 1 — backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8000

# Terminal 2 — frontend
cd frontend
npm install
npm run dev
```

### Mappls credentials (optional — enables live traffic features)

Create `backend/.env`:
```
MAPPLS_CLIENT_ID=your_client_id
MAPPLS_CLIENT_SECRET=your_client_secret
```

Create `frontend/.env`:
```
VITE_MAPPLS_MAP_KEY=your_map_sdk_key
```

Without credentials the dashboard works fully offline — only live traffic features are hidden.

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Hotspot count, violation count, model R² |
| GET | `/hotspots?limit=100` | All zones sorted by severity (max 200) |
| GET | `/hotspots/{zone_id}` | Single zone detail |
| GET | `/heatmap?hour=-1&sample=8000` | Violation density heatmap points |
| GET | `/congestion-heatmap?sample=8000` | Congestion-weighted heatmap |
| GET | `/enforcement-plan` | Patrol schedule, time-relative `is_upcoming`/`is_active` |
| GET | `/analytics` | Aggregated charts data |
| GET | `/predictions` | RandomForest next-surge per zone (6-hr horizon) |
| GET | `/model-info` | R², MAE, feature importances |
| GET | `/event-zones` | Event venues + spillover risk |
| GET | `/anomalies` | Zones spiking above AI forecast (residual z-score) |
| GET | `/summary` | KPI counts for dashboard header |
| GET | `/live-congestion` | Background-polled Mappls V/C history (top 10 zones) |
| GET | `/validate-congestion?limit=8` | On-demand Mappls ground-truth validation (rate-limited) |

---

## ML Pipeline

All computation runs **once at startup** and is served from memory cache (`_cache`). No per-request ML.

### 1 — Load & Filter
Keep only parking violation rows. Convert UTC timestamps to IST (UTC+5:30).

### 2 — DBSCAN Clustering
Haversine metric, `eps=400m`, `min_samples=15`, on 40k sampled points.  
BallTree nearest-neighbour propagates zone assignments to all 298k rows (max 800m cutoff).  
Result: **87 hotspot zones**.

### 3 — Severity Scoring (0–100)
```
log-normalised frequency  →  60 pts
peak-hour violation ratio →  25 pts
heavy-vehicle weight      →  15 pts
```
Percentile labels: top 10% = Critical · 10–25% = High · 25–60% = Medium · rest = Low  
Result: **9 Critical / 13 High / 30 Medium / 35 Low**

### 4 — Congestion Model
Per-row `congestion_mult` from violation-type lookup table:

| Violation | Multiplier |
|---|---|
| Double Parking | 3.0× |
| Near Traffic Light / Zebra Crossing | 2.8× |
| Near Road Crossing | 2.5× |
| Opposite Another Parked Vehicle | 2.2× |
| Main Road | 2.0× |
| Near Bus Stop / School / Hospital | 1.8× |
| Other Than Bus Stop | 1.5× |
| On Footpath | 1.4× |
| Wrong Parking | 1.2× |
| No Parking (baseline) | 1.0× |

Per-zone: `capacity_reduction_pct = min(75, 15 + (avg_mult − 1) × 28)`  
LOS thresholds: ≥55% → F, ≥42% → E, ≥30% → D, ≥18% → C, ≥8% → B, else A

### 5 — Demand Forecasting (RandomForest)
Features: `zone_volume`, `hour`, `hour_sin`, `hour_cos`, `day_of_week`, `is_weekend`  
Training grid: all zone×7×24 combos (empty slots filled with 0)  
Accuracy: **R²≈0.92, MAE≈3.6 violations/slot**  
Forecasts next 6 hours per zone, normalised to `risk_probability` 0–1.

### 6 — Anomaly Detection
RandomForest residuals (`actual − predicted`) per `(zone, dow, hour)` slot.  
Top decile of peak z-scores AND `excess ≥ 15` → flagged as anomaly.  
Result: **~9 anomaly zones** (a watchlist, not most zones).

### 7 — POI Geo-Tagging
Static landmark tables (metro stations, commercial hubs, event venues).  
Each zone tagged within 700m radius: `Metro Spillover`, `Commercial Area`, `Event Venue`, `Residential / Mixed`.

---

## Mappls (MapmyIndia) Integration

### Authentication
OAuth2 client-credentials flow. Token cached in memory until 60s before expiry.

### Live Traffic Tile Overlay
`VITE_MAPPLS_MAP_KEY` → frontend tile layer showing real-time road colour-coding.  
Referer-locked: works only in the browser from a registered domain.

### BPR Volume-Delay Measurement
`MAPPLS_CLIENT_ID/SECRET` → backend `route_adv` calls.  
Inverts the BPR function to derive empirical V/C from Mappls probe-vehicle travel times:

```
t/t₀ = 1 + 0.15 × (V/C)⁴
V/C  = ((t_live/t_freeflow − 1) / 0.15)^0.25
```

Measures **two perpendicular directions** (N-S + E-W, 600m each) and returns the worst direction — parking blocks whichever approach it sits on.

### Background Polling
Daemon thread polls top-10 hotspot zones every **5 minutes**, storing a **rolling 2-hour history** (24 readings, `deque(maxlen=24)`) per zone.

### Parking Jam Detection (Live tab)
Cross-references live Mappls V/C with historical parking severity:

| Status | Condition |
|---|---|
| 🅿 **SEVERE JAM** | V/C ≥ 0.7 AND parking severity ≥ 65 |
| 🅿 **JAM** | V/C ≥ 0.5 AND parking severity ≥ 45 |
| 🅿 **BUILDING** | V/C ≥ 0.35 at any monitored zone |

---

## Security

| Issue | Fix Applied |
|---|---|
| CORS wildcard `*` | Restricted to `ALLOWED_ORIGINS` env var (default: `localhost:5173,3000`) |
| Unvalidated `limit` parameter | `Query(ge=1, le=200)` — prevents oversized responses |
| Unvalidated `sample` parameter | `Query(ge=100, le=15000)` — prevents memory abuse |
| Unvalidated `hour` parameter | `Query(ge=-1, le=23)` — valid hour range only |
| `/validate-congestion` triggers N external API calls | `Query(ge=1, le=8)` + 30-second rate limit (HTTP 429) |
| Stack traces leaking on 500 errors | Custom `@app.exception_handler(Exception)` returns generic message |
| Secrets in source | All credentials in gitignored `.env` files, never in code |
| Dataset in git | `.gitignore` blocks `*.csv` — 298k police records never committed |

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Maps | Leaflet, react-leaflet, leaflet.heat |
| Charts | Recharts |
| Backend | FastAPI, Python 3.12, uvicorn |
| ML | scikit-learn (DBSCAN, BallTree, RandomForest) |
| Data | pandas, numpy |
| Live Traffic | Mappls (MapmyIndia) OAuth2 + route_adv API |
| Auth | OAuth2 client-credentials (token-cached in memory) |

---

## Presentation

```bash
open presentation.html   # or double-click in file manager
# ← → arrows / Space to navigate · F for fullscreen
```

---

## What NOT to Do

- Do **not** add `random.random()` or mock data — every metric must trace back to the CSV
- Do **not** run ML pipeline inside request handlers — use `_cache` only
- Do **not** change DBSCAN parameters without re-validating the 87-zone count
- Do **not** change severity thresholds (10/25/60) — they produce 9/13/30/35 zone distribution
- Do **not** store the CSV in git
- Do **not** commit `.env` files

---

## License

Academic / hackathon submission. Dataset courtesy of Bengaluru Traffic Police (anonymized).
