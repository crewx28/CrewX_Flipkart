"""Generate the Vismap pitch deck as a .pptx (dark themed, 15 slides).

Run:  python make_ppt.py  →  Vismap_Pitch.pptx
Deps: pip install python-pptx
"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

# ── palette ───────────────────────────────────────────────────────────────────
BG     = RGBColor(0x06, 0x0B, 0x18)
PANEL  = RGBColor(0x0D, 0x14, 0x24)
LINE   = RGBColor(0x1E, 0x29, 0x3B)
TXT    = RGBColor(0xE2, 0xE8, 0xF0)
MUT    = RGBColor(0x94, 0xA3, 0xB8)
DIM    = RGBColor(0x64, 0x74, 0x8B)
BLUE   = RGBColor(0x3B, 0x82, 0xF6)
CYAN   = RGBColor(0x06, 0xB6, 0xD4)
GREEN  = RGBColor(0x22, 0xC5, 0x5E)
ORANGE = RGBColor(0xF9, 0x73, 0x16)
RED    = RGBColor(0xDC, 0x26, 0x26)
REDLT  = RGBColor(0xF8, 0x71, 0x71)
YELLOW = RGBColor(0xEA, 0xB3, 0x08)
VIOLET = RGBColor(0x8B, 0x5C, 0xF6)
EMER   = RGBColor(0x34, 0xD3, 0x99)
FUCH   = RGBColor(0xE8, 0x79, 0xF9)

prs = Presentation()
prs.slide_width  = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]
SW, SH = prs.slide_width, prs.slide_height


def slide():
    s = prs.slides.add_slide(BLANK)
    r = s.shapes.add_shape(1, 0, 0, SW, SH)
    r.fill.solid(); r.fill.fore_color.rgb = BG
    r.line.fill.background()
    r.shadow.inherit = False
    return s


def box(s, x, y, w, h, fill=None, line=None, line_w=1.0):
    shp = s.shapes.add_shape(5, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.shadow.inherit = False
    if fill is None:
        shp.fill.background()
    else:
        shp.fill.solid(); shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line; shp.line.width = Pt(line_w)
    try:
        shp.adjustments[0] = 0.06
    except Exception:
        pass
    return shp


def text(s, x, y, w, h, runs, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, sp_after=6):
    """runs: list of paragraphs; each paragraph = list of (txt, size, color, bold)."""
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame; tf.word_wrap = True; tf.vertical_anchor = anchor
    for pi, para in enumerate(runs):
        p = tf.paragraphs[0] if pi == 0 else tf.add_paragraph()
        p.alignment = align; p.space_after = Pt(sp_after); p.space_before = Pt(0)
        for (t, sz, col, bold) in para:
            run = p.add_run(); run.text = t
            run.font.size = Pt(sz); run.font.color.rgb = col; run.font.bold = bold
            run.font.name = "Segoe UI"
    return tb


def kicker(s, t):
    text(s, 0.92, 0.55, 11, 0.5, [[(t.upper(), 13, BLUE, True)]])


def card(s, x, y, w, h, accent=None, bg=PANEL, border=LINE, border_w=1):
    c = box(s, x, y, w, h, fill=bg, line=border, line_w=border_w)
    if accent:
        box(s, x, y, 0.07, h, fill=accent)
    return c


def pill(s, x, y, t, col=LINE, txtcol=TXT, w=2.7):
    p = s.shapes.add_shape(5, Inches(x), Inches(y), Inches(w), Inches(0.42))
    p.shadow.inherit = False
    p.fill.solid(); p.fill.fore_color.rgb = PANEL
    p.line.color.rgb = col; p.line.width = Pt(1)
    try: p.adjustments[0] = 0.5
    except Exception: pass
    tf = p.text_frame; tf.word_wrap = False
    par = tf.paragraphs[0]; par.alignment = PP_ALIGN.CENTER
    run = par.add_run(); run.text = t
    run.font.size = Pt(11.5); run.font.bold = True
    run.font.color.rgb = txtcol; run.font.name = "Segoe UI"


# ── 1  TITLE ──────────────────────────────────────────────────────────────────
s = slide()
b = box(s, 0.92, 0.7, 0.85, 0.85, fill=BLUE); b.adjustments[0] = 0.25
text(s, 0.92, 0.7, 0.85, 0.85, [[("🚦", 30, TXT, True)]],
     align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
text(s, 1.95, 0.72, 6, 0.9,
     [[("VISMAP", 18, TXT, True)], [("PARKING INTELLIGENCE", 11, BLUE, True)]])
text(s, 0.92, 1.95, 11, 0.4, [[("FLIPKART HACKATHON · VISMAP", 13, BLUE, True)]])
text(s, 0.9, 2.5, 11.5, 2.0,
     [[("AI Parking Intelligence for", 46, TXT, True)],
      [("Bengaluru's Traffic", 46, BLUE, True)]], sp_after=2)
text(s, 0.92, 4.5, 10.5, 1.2,
     [[("Turning ", 19, MUT, False), ("298,450", 19, BLUE, True),
       (" real police violation records into proactive, data-driven enforcement.", 19, MUT, False)]])
# 5 title pills
for i, (t, c, tc) in enumerate([
    ("🗺️ Live Command Map",      LINE, TXT),
    ("🅿 Parking Jam Detection",  RED,  REDLT),
    ("🤖 RandomForest Forecast",  LINE, TXT),
    ("📊 Congestion Economics",   LINE, TXT),
    ("✅ Mappls Live V/C BPR",    EMER, EMER),
]):
    pill(s, 0.92 + i*2.42, 5.8, t, col=c, txtcol=tc, w=2.33)


# ── 2  PROBLEM ────────────────────────────────────────────────────────────────
s = slide(); kicker(s, "The Problem")
text(s, 0.9, 1.0, 11.5, 1.0,
     [[("Poor Visibility on Parking-Induced Congestion", 34, TXT, True)]])
text(s, 0.92, 1.95, 11.4, 0.9,
     [[("Illegal parking near commercial areas, metro stations, and events chokes "
        "carriageways and intersections.", 18, MUT, False)]])
probs = [
    ("Reactive",      "Officers react after congestion — no priority ranking, no predictive data.", ORANGE),
    ("No Visibility", "No heatmap linking parking violations to their real traffic-flow impact.", ORANGE),
    ("No Priorities", "Impossible to know which zones to enforce first with limited resources.", ORANGE),
]
for i, (h, d, col) in enumerate(probs):
    x = 0.92 + i*4.05
    card(s, x, 3.0, 3.8, 1.9, accent=col)
    text(s, x+0.25, 3.2, 3.4, 1.6, [[(h, 19, col, True)], [(d, 14, MUT, False)]], sp_after=8)
text(s, 0.92, 5.3, 11.4, 1.4,
     [[("Direction: ", 17, DIM, False),
       ("How can AI detect parking hotspots and quantify their impact on traffic flow "
        "to enable targeted enforcement?", 17, TXT, True)]])


# ── 3  SOLUTION ───────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Our Solution")
text(s, 0.9, 1.0, 11.5, 0.9, [[("A Real-Time Enforcement Command Center", 34, TXT, True)]])
text(s, 0.92, 1.9, 11.4, 0.8,
     [[("Detect, quantify, forecast, and validate — converting raw data into a daily patrol plan.",
        18, MUT, False)]])
stats = [
    ("87",      "Hotspot zones auto-detected (DBSCAN)",  BLUE),
    ("0.92",    "RandomForest forecast R² — real ML",    GREEN),
    ("LOS A–F", "Traffic-engineering congestion grade",   ORANGE),
    ("~80%",    "Hotspots confirmed by live Mappls traffic", EMER),
]
for i, (n, l, col) in enumerate(stats):
    x = 0.92 + i*3.0
    card(s, x, 3.0, 2.85, 2.2, accent=col)
    text(s, x+0.22, 3.25, 2.45, 1.8, [[(n, 32, col, True)], [(l, 13.5, MUT, False)]], sp_after=8)


# ── 3b  UNIQUE — 6 things no other team did ───────────────────────────────────
s = slide(); kicker(s, "What Makes Us Different")
text(s, 0.9, 1.0, 11.5, 0.9, [[("6 Things No Other Team Did", 34, TXT, True)]])

CARD_W = 3.75
GAP    = 0.27
ROW_H  = 1.82
uniq = [
    ("① BPR Flow Measurement",
     'We don\'t compute a "score." We invert the Bureau of Public Roads formula on live '
     'Mappls travel times to derive actual PCU/hr — the unit a traffic engineer would publish.',
     CYAN),
    ("② Dual-Source Jam Proof",
     "A jam is flagged only when two independent signals agree simultaneously — "
     "historical severity AND live Mappls V/C. One source alone is not enough.",
     RED),
    ("③ N-S + E-W Dual Axis",
     "Mappls is queried in two perpendicular directions per zone, worst direction wins. "
     "Parking blocks whichever approach it sits on — a single axis misses 50% of layouts.",
     VIOLET),
    ("④ Real Traffic Engineering",
     "Every metric has a citation: HCM for LOS grades, 1,800 PCU/hr Bengaluru capacity, "
     "BPR 1964 volume-delay, person-hours lost. Not invented scores.",
     YELLOW),
    ("⑤ Per-Zone Live Modal + Forecast Strip",
     "Clicking any zone opens Mappls live traffic tile + satellite image + 7-bar RF forecast "
     "(current hour + next 6). Live readings stored in deque(120) — real 2-hr sparklines.",
     BLUE),
    ("⑥ Residual Anomaly Detection",
     "Anomaly zones are NOT just the highest-severity zones. They are where reality deviates "
     "from what the AI predicted — using RandomForest residual z-scores.",
     FUCH),
]
for i, (h, d, col) in enumerate(uniq):
    col_i = i % 3
    row_i = i // 3
    x = 0.92 + col_i * (CARD_W + GAP)
    y = 2.0 + row_i * (ROW_H + 0.2)
    card(s, x, y, CARD_W, ROW_H, accent=col)
    text(s, x+0.25, y+0.18, CARD_W-0.35, ROW_H-0.28,
         [[(h, 14, col, True)], [(d, 11.5, MUT, False)]], sp_after=5)


# ── 3c  UNIQUE — the core innovation ─────────────────────────────────────────
s = slide(); kicker(s, "The Core Innovation")
text(s, 0.9, 1.0, 11.5, 0.9, [[("We Measure.  Everyone Else Scores.", 34, TXT, True)]])
text(s, 0.92, 1.85, 11.4, 0.75,
     [[("Most dashboards assign an arbitrary 'parking impact score.' We produce a number in ",
        17, MUT, False),
       ("engineering units", 17, TXT, True),
       (" — PCU/hr — derived from live probe-vehicle travel times, "
        "cross-validated against a known traffic-flow formula.", 17, MUT, False)]])

# Three-box flow diagram
BOX_W = 3.5
BOX_H = 2.2
BOX_Y = 2.9
flow_boxes = [
    ("📋", "298K Records",
     "Historical parking severity per zone (0-100 score)", PANEL, LINE),
    ("🛣", "Mappls route_adv",
     "Live probe-vehicle travel time (N-S + E-W BPR inversion)",
     RGBColor(0x0A, 0x16, 0x28), RGBColor(0x1D, 0x4E, 0xD8)),
    ("📐", "PCU/hr  V/C  LOS",
     "Engineering units. Challenge a traffic engineer.",
     RGBColor(0x0F, 0x1F, 0x0F), RGBColor(0x16, 0x65, 0x34)),
]
for i, (icon, title, desc, bg, border) in enumerate(flow_boxes):
    x = 0.92 + i*4.2
    box(s, x, BOX_Y, BOX_W, BOX_H, fill=bg, line=border)
    text(s, x, BOX_Y+0.15, BOX_W, 0.55, [[(icon, 26, TXT, False)]],
         align=PP_ALIGN.CENTER)
    col = CYAN if i == 1 else (GREEN if i == 2 else TXT)
    text(s, x+0.12, BOX_Y+0.72, BOX_W-0.24, 0.5, [[(title, 15, col, True)]],
         align=PP_ALIGN.CENTER)
    text(s, x+0.12, BOX_Y+1.18, BOX_W-0.24, 0.9, [[(desc, 12, MUT, False)]],
         align=PP_ALIGN.CENTER, sp_after=2)

# connectors
text(s, 4.55, BOX_Y+0.75, 0.5, 0.7, [[("+", 28, DIM, True)]], align=PP_ALIGN.CENTER)
text(s, 8.75, BOX_Y+0.75, 0.5, 0.7, [[(">", 28, DIM, True)]], align=PP_ALIGN.CENTER)

# quote box
box(s, 0.92, 5.38, 11.5, 1.38,
    fill=RGBColor(0x0A, 0x16, 0x28), line=RGBColor(0x1E, 0x3A, 0x5F), line_w=1.2)
text(s, 1.12, 5.5, 11.1, 1.1,
     [[("\"The only submission that doesn't just detect parking hotspots — it measures, "
        "in real-time and in engineering units, how many PCU/hr those hotspots are blocking, "
        "then proves it by comparing BPR-derived estimates against live Mappls probe-vehicle data.\"",
        14, TXT, False)]],
     sp_after=0)


# ── 4  PIPELINE ───────────────────────────────────────────────────────────────
s = slide(); kicker(s, "How It Works · ML Pipeline")
text(s, 0.9, 1.0, 11.5, 0.9, [[("From 298K Rows to Ranked Hotspots", 34, TXT, True)]])
steps = [
    ("1 · Load & Filter",  "Parking only · UTC→IST"),
    ("2 · DBSCAN",         "Haversine → 87 zones"),
    ("3 · Severity",       "Freq + peak + weight"),
    ("4 · Congestion",     "HCM capacity loss + LOS"),
    ("5 · Forecast",       "RandomForest surge"),
]
for i, (t, d) in enumerate(steps):
    x = 0.92 + i*2.42
    card(s, x, 2.7, 2.2, 1.5)
    text(s, x+0.18, 2.85, 1.9, 1.3, [[(t, 14, TXT, True)], [(d, 11.5, DIM, False)]], sp_after=6)
    if i < 4:
        text(s, x+2.12, 2.95, 0.4, 1.0, [[(">", 22, DIM, True)]], align=PP_ALIGN.CENTER)
text(s, 0.92, 4.8, 11.4, 1.2,
     [[("Runs once at startup, cached in memory — every response is instant. ", 18, MUT, False),
       ("No fake or random data: every metric traces back to the CSV.", 18, TXT, True)]])


# ── 5  CONGESTION ─────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Quantifying Impact")
text(s, 0.9, 1.0, 11.5, 0.9, [[("Congestion Impact Model (HCM Proxy)", 34, TXT, True)]])
card(s, 0.92, 2.3, 5.6, 1.9)
text(s, 1.15, 2.5, 5.1, 1.6,
     [[("Multipliers", 18, TXT, True)],
      [("Double Parking 3.0× · Near Signal 2.8× · Main Road 2.0× · No Parking 1.0×",
        14.5, MUT, False)]], sp_after=10)
card(s, 6.75, 2.3, 5.6, 1.9)
text(s, 6.98, 2.5, 5.1, 1.6,
     [[("Derived per zone", 18, TXT, True)],
      [("Capacity reduction % · PCU/hr blocked · Person-hours lost · LOS A–F · Rs loss",
        14.5, MUT, False)]], sp_after=10)
imp = [
    ("Rs 2.6 Cr", "weekly city-wide loss",       YELLOW),
    ("1,800",     "PCU/hr capacity baseline",     ORANGE),
    ("2 layers",  "density vs congestion heatmap", BLUE),
]
for i, (n, l, col) in enumerate(imp):
    x = 0.92 + i*4.05
    text(s, x, 4.7, 3.8, 1.3, [[(n, 38, col, True)], [(l, 14, MUT, False)]], sp_after=4)


# ── 6  FORECAST ───────────────────────────────────────────────────────────────
s = slide(); kicker(s, 'The "AI-Driven" Part')
text(s, 0.9, 1.0, 11.5, 0.9, [[("Predictive Demand Model", 34, TXT, True)]])
text(s, 0.92, 1.9, 11.4, 0.8,
     [[("A RandomForest regressor predicts violations for any (zone, day-of-week, hour) slot.",
        18, MUT, False)]])
fc = [
    ("R2 0.92", "accuracy on held-out test data",  GREEN),
    ("MAE 3.6", "mean error in violations / slot",  GREEN),
    ("6 hr",    "next-surge horizon + risk score",  GREEN),
]
for i, (n, l, col) in enumerate(fc):
    x = 0.92 + i*4.05
    card(s, x, 3.0, 3.8, 1.7, accent=col)
    text(s, x+0.25, 3.25, 3.3, 1.3, [[(n, 30, col, True)], [(l, 14, MUT, False)]], sp_after=8)
text(s, 0.92, 5.1, 11.4, 1.0,
     [[("Features: zone volume · cyclic hour (sin/cos) · day-of-week · weekend. "
        "Drives live Next Surge alerts and pre-emptive patrol timing.", 17, MUT, False)]])


# ── 7  CONTEXT ────────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Why Each Zone Chokes")
text(s, 0.9, 1.0, 11.5, 0.9, [[("Context, Road Type & Anomalies", 34, TXT, True)]])
ctx = [
    ("POI Geo-Tagging",
     "Tagged vs metro, commercial & event venues — Metro Spillover, Commercial, "
     "Event, Residential.", VIOLET),
    ("Road Context",
     "Classified into Intersection / Signal, Arterial, or Mid-block — "
     "addresses choked intersections.", ORANGE),
    ("Anomaly Detection",
     "RF residuals flag top ~10% spiking above forecast — "
     "e.g. Hulimavu +97 above forecast.", FUCH),
]
for i, (h, d, col) in enumerate(ctx):
    x = 0.92 + i*4.05
    card(s, x, 2.6, 3.8, 2.3, accent=col)
    text(s, x+0.25, 2.8, 3.3, 2.0, [[(h, 18, col, True)], [(d, 13.5, MUT, False)]], sp_after=8)
text(s, 0.92, 5.3, 11.4, 0.8,
     [[("Plus an Event Overlay mapping spillover risk around stadiums, malls & "
        "exhibition grounds.", 17, MUT, False)]])


# ── 8  VALIDATION ─────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Ground-Truth Validation")
text(s, 0.9, 1.0, 11.5, 0.9,
     [[("Validated Against Mappls Live Traffic", 34, TXT, True)]])
text(s, 0.92, 1.9, 11.4, 0.8,
     [[("We don't just claim congestion — we verify it against real-time MapmyIndia traffic.",
        18, MUT, False)]])
val = [
    ("~80%", "AI hotspots confirmed congested by live traffic", EMER),
    ("52%",  "mean live congestion at flagged zones",           ORANGE),
    ("Live", "Mappls traffic-tile overlay on the map",          BLUE),
]
for i, (n, l, col) in enumerate(val):
    x = 0.92 + i*4.05
    card(s, x, 3.0, 3.8, 1.7, accent=col)
    text(s, x+0.25, 3.25, 3.3, 1.3, [[(n, 30, col, True)], [(l, 13.5, MUT, False)]], sp_after=8)
text(s, 0.92, 5.1, 11.4, 1.0,
     [[("Honest framing: our % is parking-attributable; Mappls is total congestion — "
        "so we validate by ", 16, MUT, False),
       ("confirmation + correlation", 16, TXT, True),
       (", not absolute equality.", 16, MUT, False)]])


# ── 9  SCREENS — 4 operational tabs ──────────────────────────────────────────
s = slide(); kicker(s, "The Dashboard")
text(s, 0.9, 1.0, 11.5, 0.9, [[("Four Operational Tabs", 34, TXT, True)]])
TABS = [
    ("Live Command",
     "Dual heatmap, glowing hotspot markers, congestion circles, live V/C overlay, "
     "anomaly watch, RF predictions.", BLUE),
    ("P Live Traffic",
     "Mappls traffic tile heatmap + BPR V/C circles + real-time Parking Jam detection "
     "(SEVERE / JAM / BUILDING).", RED),
    ("Enforcement Planner",
     "Ranked patrol missions with deploy times, LOS/PCU per mission, "
     "acknowledge workflow & efficiency score.", GREEN),
    ("Analytics",
     "LOS distribution, capacity loss by zone, hourly/weekly trends, "
     "area-type attribution & economic impact.", VIOLET),
]
CW = 2.7
for i, (h, d, col) in enumerate(TABS):
    x = 0.92 + i*(CW+0.1)
    card(s, x, 2.6, CW, 2.5, accent=col)
    text(s, x+0.22, 2.8, CW-0.3, 2.2,
         [[(h, 16, col, True)], [(d, 12, MUT, False)]], sp_after=6)
text(s, 0.92, 5.4, 11.4, 0.8,
     [[("Landing page → Login (role-based) → Officer dashboard · SSE live updates · "
        "Zone Detail modal: Mappls tile + satellite + AI forecast strip.", 17, MUT, False)]])


# ── 9b  LIVE — Parking-Induced Jam Detection ──────────────────────────────────
s = slide(); kicker(s, "New · Live Mappls Integration")
text(s, 0.9, 1.0, 11.5, 0.9,
     [[("Parking-Induced Jam Detection", 34, TXT, True)]])
text(s, 0.92, 1.85, 11.4, 0.75,
     [[("The Live Traffic tab cross-references two data sources in real time to detect "
        "active parking jams — not predicted, but ", 17, MUT, False),
       ("confirmed right now.", 17, TXT, True)]])

# Three source cards
src_cards = [
    ("Historical Input",
     "Parking violation severity (0-100) from 298k police records. "
     "Knows which zones have the worst illegal parking historically.", PANEL, LINE, MUT),
    ("JAM THRESHOLDS",
     None, RGBColor(0x11, 0x18, 0x27), RGBColor(0x1E, 0x3A, 0x5F), CYAN),
    ("Live Mappls Input",
     "route_adv N-S + E-W BPR measurement every 60 seconds via SSE. V/C confirms "
     "those zones are actually congested right now.", PANEL, LINE, MUT),
]
for i, (title, desc, bg, border, title_col) in enumerate(src_cards):
    x = 0.92 + i*4.15
    box(s, x, 2.85, 3.85, 2.2, fill=bg, line=border)
    text(s, x+0.15, 3.0, 3.55, 0.45, [[(title, 14, title_col, True)]],
         align=PP_ALIGN.CENTER)
    if desc:
        text(s, x+0.15, 3.5, 3.55, 1.4, [[(desc, 12, MUT, False)]],
             align=PP_ALIGN.CENTER, sp_after=2)
    else:
        thresholds = [
            ("SEVERE",   "V/C >= 0.7 + severity >= 65", RED),
            ("JAM",      "V/C >= 0.5 + severity >= 45", ORANGE),
            ("BUILDING", "V/C >= 0.35",                 YELLOW),
        ]
        for j, (lbl, cond, col2) in enumerate(thresholds):
            text(s, x+0.1, 3.45 + j*0.43, 3.65, 0.4,
                 [[(lbl + "  ", 13, col2, True), (cond, 11.5, MUT, False)]],
                 align=PP_ALIGN.CENTER)

# stat row
for i, (v, k, col) in enumerate([
    ("V/C",  "BPR: ((t/t0-1)/0.15)^0.25",                   RED),
    ("SSE",  "push to browser after each 60s Mappls poll", BLUE),
    ("2 hr", "rolling history per zone (deque 120 readings)", EMER),
]):
    x = 0.92 + i*4.05
    text(s, x, 5.3, 3.8, 1.0,
         [[(v, 30, col, True)], [(k, 12.5, MUT, False)]], sp_after=4)


# ── 10  TECH ──────────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Built With")
text(s, 0.9, 1.0, 11.5, 0.9, [[("Tech Stack", 34, TXT, True)]])
tech = [
    ("Frontend",     "React 18 · Tailwind · Leaflet + heat · Recharts · SSE"),
    ("Backend",      "FastAPI · Python 3.12 · lifespan cache · SSE push"),
    ("ML",           "scikit-learn · DBSCAN · BallTree · RandomForest"),
    ("Ground-Truth", "Mappls OAuth2 · route_adv · BPR dual-axis · still_image"),
]
for i, (h, d) in enumerate(tech):
    x = 0.92 + i*3.0
    card(s, x, 2.8, 2.85, 2.0)
    text(s, x+0.22, 3.0, 2.45, 1.7, [[(h, 17, TXT, True)], [(d, 13, MUT, False)]], sp_after=8)
text(s, 0.92, 5.2, 11.4, 0.9,
     [[("16 REST + 1 SSE endpoint · CORS restricted · FastAPI Query bounds · 30s rate limit · "
        "role-based auth (admin + officer) · secrets in gitignored .env.", 16, MUT, False)]])


# ── 11  MATCH ─────────────────────────────────────────────────────────────────
s = slide(); kicker(s, "Problem-Statement Coverage")
text(s, 0.9, 0.95, 11.5, 0.9, [[("How Well It Matches", 34, TXT, True)]])
b = box(s, 0.92, 2.0, 3.3, 3.3, fill=PANEL, line=GREEN, line_w=2.5)
b.adjustments[0] = 0.5
text(s, 0.92, 2.0, 3.3, 3.3,
     [[("97%", 60, GREEN, True)], [("problem match", 15, MUT, False)]],
     align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE, sp_after=4)
rows = [
    ("Detect illegal-parking hotspots",     "87 zones · DBSCAN"),
    ("Heatmap: violations vs congestion",    "Dual-layer"),
    ("Quantify impact on traffic flow",      "LOS + PCU/hr + economics"),
    ("Prioritize enforcement zones",         "Ranked missions · officer portal"),
    ("Proactive (not reactive)",             "RF forecast + surge alerts"),
    ("Metro / commercial / event spillover", "POI tagging"),
    ("Ground-truth live validation",         "Mappls BPR + jam detection"),
]
for i, (r, st) in enumerate(rows):
    y = 2.0 + i*0.47
    text(s, 4.6, y, 5.4, 0.45, [[(r, 14.5, TXT, False)]])
    text(s, 10.1, y, 2.6, 0.45, [[("  " + st, 13, GREEN, True)]])
text(s, 0.92, 5.5, 11.4, 0.7,
     [[("Remaining ~3% = live IoT / ANPR sensor infrastructure — "
        "out of scope for an offline dataset.", 13, DIM, False)]])


# ── 12  CLOSING ───────────────────────────────────────────────────────────────
s = slide()
b = box(s, 0.92, 0.7, 0.85, 0.85, fill=BLUE); b.adjustments[0] = 0.25
text(s, 0.92, 0.7, 0.85, 0.85, [[("🚦", 30, TXT, True)]],
     align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
text(s, 1.95, 0.72, 6, 0.9,
     [[("VISMAP", 18, TXT, True)], [("PARKING INTELLIGENCE", 11, BLUE, True)]])
text(s, 0.9, 2.2, 11.6, 1.8,
     [[("Reactive patrolling →", 42, TXT, True)],
      [("targeted, AI-driven enforcement.", 42, BLUE, True)]], sp_after=2)
text(s, 0.92, 4.2, 11.4, 0.9,
     [[("Detect. Quantify. Forecast. Validate. Every metric traceable — "
        "and confirmed against live traffic.", 18, MUT, False)]])
# 5 closing pills
for i, (t, c, tc) in enumerate([
    ("298K records",         GREEN, GREEN),
    ("87 hotspots",          BLUE,  BLUE),
    ("R2=0.92",              GREEN, GREEN),
    ("80% validated",        EMER,  EMER),
    ("P Live Jam Detection", RED,   REDLT),
]):
    pill(s, 0.92 + i*2.45, 5.2, t, col=c, txtcol=tc, w=2.33)
text(s, 0.92, 6.2, 11.4, 0.7,
     [[("Thank you.  ", 22, TXT, True),
       ("Demo: bash start.sh   localhost:5173", 16, MUT, False)]])


# ── save ──────────────────────────────────────────────────────────────────────
out = "Vismap_Pitch.pptx"
prs.save(out)
print(f"saved {out}  ({len(prs.slides._sldIdLst)} slides)")
