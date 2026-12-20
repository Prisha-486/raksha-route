"""Raksha Route - Trauma Gap analysis.
For sample points along Tamil Nadu national/state highways (OpenStreetMap), apply the SAME rule as
app/src/engine/rank.js and report how often 'nearest hospital' is not the right one.

Run:  pip install requests shapely
      python analysis/trauma_gap.py                 (downloads highways from OpenStreetMap, needs internet once)
      python analysis/trauma_gap.py --source grid   (offline TEST only: evenly spaced points, NOT highways)
Outputs: analysis/summary.json, analysis/worst_points.csv, analysis/trauma_gap_map.svg
"""
import argparse, csv, json, math, statistics, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUDGET, RANGE, STEP_KM = 30, 60, 5          # same parameters as the app (SPEC.md)
MIRRORS = ["https://lz4.overpass-api.de/api/interpreter", "https://z.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
           "https://overpass.private.coffee/api/interpreter", "https://overpass.osm.jp/api/interpreter",
           "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]   # free public servers; they are often busy

def hav(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

def est_minutes(km):                          # SPEC.md: km * 1.4 / 40 * 60
    return km * 1.4 / 40 * 60
def round1(x):                                # same rounding as JavaScript Math.round(x*10)/10
    return math.floor(x * 10 + 0.5) / 10

def classify(lat, lng, hospitals):
    """Port of rank() in app/src/engine/rank.js. Returns zone, primary hospital, and the times we report."""
    sc = sorted(({"h": h, "m": round1(est_minutes(hav(lat, lng, h["lat"], h["lng"])))} for h in hospitals),
                key=lambda s: (s["m"], s["h"]["tier"], s["h"]["name"]))
    any_ = sc[0]
    trauma = next((s for s in sc if s["h"]["tier"] <= 2), None)          # nearest T1/T2 at any distance (for the gap metric)
    cap = [s for s in sc if s["h"]["tier"] <= 3]
    t_budget = next((s for s in sc if s["h"]["tier"] <= 2 and s["m"] <= BUDGET), None)
    if t_budget:
        zone, primary = ("ok" if any_["h"]["tier"] <= 2 else "bypass"), t_budget
    else:
        stab = next((s for s in cap if s["m"] <= RANGE), None)
        zone, primary = ("stabilise", stab) if stab else ("gap", None)
    return dict(zone=zone, primary=primary["h"]["id"] if primary else None, t_any=any_["m"], any_tier=any_["h"]["tier"],
                t_trauma=trauma["m"] if trauma else None, trauma_name=trauma["h"]["name"] if trauma else None,
                t_cap=cap[0]["m"] if cap else None)

# ---------- sampling ----------
def load_districts():
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from shapely.prepared import prep
    out = []
    for d in json.load(open(ROOT / "app/public/tn_districts.json"))["districts"]:
        polys = [Polygon(r) for r in d["r"] if len(r) > 3]
        mp = unary_union([p.buffer(0) for p in polys]); out.append((d["n"], mp, prep(mp)))
    return out

def which_district(districts, lat, lng):
    from shapely.geometry import Point
    pt = Point(lng, lat)
    return next((n for n, _, pp in districts if pp.contains(pt)), None)

def along(coords, step_km, carry=0.0):
    """Place a point every step_km along a polyline [(lat,lng),...]."""
    pts, need = [], step_km - carry
    for (a, b), (c, d) in zip(coords, coords[1:]):
        seg = hav(a, b, c, d)
        pos = 0.0
        while seg - pos >= need:
            pos += need; f = pos / seg if seg else 0
            pts.append((a + (c - a) * f, b + (d - b) * f)); need = step_km
        need -= seg - pos
    return pts

def overpass(bbox, cache):
    import requests
    if cache.exists(): return json.load(open(cache))
    q = f'[out:json][timeout:120];way["highway"~"^(trunk|primary)$"]["ref"~"^(NH|SH)"]({bbox});out geom;'
    for attempt in range(2):                     # try every mirror, wait, then try them all once more
        for url in MIRRORS:
            try:
                r = requests.post(url, data={"data": q}, timeout=150, headers={"User-Agent": "raksha-route-hackathon/1.0"})
                data = r.json() if r.status_code == 200 else None     # a busy server sends HTML, not JSON
                if data is not None:
                    cache.parent.mkdir(parents=True, exist_ok=True); cache.write_text(r.text); return data
                print(f"  {url.split('/')[2]}: status {r.status_code}, trying next server...")
            except Exception as e:
                print(f"  {url.split('/')[2]}: {type(e).__name__}, trying next server...")
            time.sleep(3)
        print("  all servers busy, waiting 30 s..."); time.sleep(30)
    return None

def sample_highways(districts):
    pts, seen = [], set()
    for name, mp, _ in districts:
        w, s, e, n = mp.bounds
        print("downloading highways:", name)
        data = overpass(f"{s:.3f},{w:.3f},{n:.3f},{e:.3f}", ROOT / f"data/processed/osm_cache/{name}.json")
        if data is None:
            print(f"  SKIPPED {name}: OpenStreetMap servers busy. Rerun later; finished districts are cached."); continue
        for way in data.get("elements", []):
            coords = [(g["lat"], g["lon"]) for g in way.get("geometry", [])]
            for lat, lng in along(coords, STEP_KM):
                key = (round(lat, 3), round(lng, 3))
                if key in seen: continue
                seen.add(key); dist = which_district(districts, lat, lng)
                if dist: pts.append((lat, lng, dist))
        time.sleep(1.5)
    return pts

def sample_ne(districts):
    """Fallback: Natural Earth major roads (public domain), clipped to Tamil Nadu. Coarser than OpenStreetMap NH/SH."""
    data = json.load(open(ROOT / "app/public/tn_highways_ne.json")); pts, seen = [], set()
    for ln in data["lines"]:
        for lat, lng in along([(y, x) for x, y in ln["c"]], STEP_KM):
            key = (round(lat, 3), round(lng, 3))
            if key in seen: continue
            seen.add(key); d = which_district(districts, lat, lng)
            if d: pts.append((lat, lng, d))
    return pts

def sample_grid(districts):          # TEST ONLY: not highways
    pts, lat = [], 8.0
    while lat < 13.6:
        lng = 76.2
        while lng < 80.4:
            d = which_district(districts, lat, lng)
            if d: pts.append((lat, lng, d))
            lng += STEP_KM / (111.32 * math.cos(lat * math.pi / 180))
        lat += STEP_KM / 110.57
    return pts

# ---------- run ----------
def share(xs, f): return round(sum(1 for x in xs if f(x)) / len(xs), 3) if xs else None
def summarize(rows):
    ex = [r["t_trauma"] - r["t_any"] for r in rows if r["zone"] == "bypass" and r["t_trauma"] is not None]
    return dict(n_points=len(rows),
                zone_share={z: share(rows, lambda r, z=z: r["zone"] == z) for z in ("ok", "bypass", "stabilise", "gap")},
                median_extra_minutes_bypass=round(statistics.median(ex), 1) if ex else None,
                within_30min_of_T1T2=share(rows, lambda r: r["t_trauma"] is not None and r["t_trauma"] <= 30),
                within_60min_of_T1T2=share(rows, lambda r: r["t_trauma"] is not None and r["t_trauma"] <= 60),
                within_60min_of_T1_to_T3=share(rows, lambda r: r["t_cap"] is not None and r["t_cap"] <= 60),
                nearest_hospital_not_T1T2=share(rows, lambda r: r["any_tier"] > 2))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--source", choices=["osm", "ne", "grid"], default="osm")
    ap.add_argument("--only", default="", help="comma list of district names, e.g. Chennai,Kancheepuram"); a = ap.parse_args()
    hospitals = json.load(open(ROOT / "app/public/hospitals.json"))
    districts = load_districts()
    if a.only: districts = [d for d in districts if any(o.strip().lower() in d[0].lower() for o in a.only.split(","))]
    src = a.source
    pts = sample_highways(districts) if src == "osm" else sample_ne(districts) if src == "ne" else sample_grid(districts)
    if not pts and src == "osm":
        print("OpenStreetMap unreachable: falling back to Natural Earth major roads (coarser)."); src = "ne"; pts = sample_ne(districts)
    print("sample points:", len(pts))
    if not pts: sys.exit("No sample points. OpenStreetMap was unreachable; try again in a few minutes.")
    rows = []
    for lat, lng, d in pts:
        r = classify(lat, lng, hospitals); r.update(lat=round(lat, 4), lng=round(lng, 4), district=d); rows.append(r)
    by = {}
    for r in rows: by.setdefault(r["district"], []).append(r)
    summary = dict(
        sampling={"osm": "OpenStreetMap NH/SH highway points every 5 km", "ne": "Natural Earth major-road points every 5 km (coarse: major roads only, not the full NH/SH network)",
                  "grid": "TEST GRID every 5 km: NOT highways, do not report as results"}[src],
        tiers_provisional=True, hospitals_used=len(hospitals), tier_counts={t: sum(1 for h in hospitals if h["tier"] == t) for t in (1, 2, 3, 4)},
        total=summarize(rows), per_district={k: summarize(v) for k, v in sorted(by.items())},
        assumptions=["Points are sampled highway locations, not real crashes.",
                     "Times are straight-line km x 1.4 / 40 km/h (estimated), not road routing, no traffic.",
                     "Only hospitals in hospitals.json are counted; unlisted clinics are missing, so 'nearest hospital' gaps are conservative.",
                     "Tiers are provisional (pipeline/tier_rules.json), not a clinical grading.",
                     "District names/boundaries are the older 30-district layout (approximate)."])
    json.dump(summary, open(ROOT / "analysis/summary.json", "w"), indent=2)
    worst = sorted((r for r in rows if r["t_trauma"] is not None), key=lambda r: -r["t_trauma"])[:10]
    with open(ROOT / "analysis/worst_points.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["lat", "lng", "district", "zone", "t_trauma", "t_any", "trauma_name"], extrasaction="ignore")
        w.writeheader(); w.writerows(worst)
    write_map(districts, rows, hospitals, summary["sampling"])
    t = summary["total"]
    print(f"\n{summary['sampling']}\nzones: {t['zone_share']}\nmedian extra minutes (bypass points): {t['median_extra_minutes_bypass']}")
    print(f"within 30 min of T1/T2: {t['within_30min_of_T1T2']} | within 60 min: {t['within_60min_of_T1T2']} | nearest hospital not T1/T2: {t['nearest_hospital_not_T1T2']}")
    print("wrote analysis/summary.json, worst_points.csv, trauma_gap_map.svg")

def write_map(districts, rows, hospitals, title):
    k = math.cos(math.radians(10.8)); X = lambda lng: round(lng * k, 3); Y = lambda lat: round(-lat, 3)
    col = {"ok": "#2A8C82", "bypass": "#0B5F58", "stabilise": "#D97706", "gap": "#C8102E"}
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{76*k:.2f} -13.8 {4.5*k:.2f} 6.1" font-family="sans-serif"><rect x="{76*k:.2f}" y="-13.8" width="{4.5*k:.2f}" height="6.1" fill="#E3EAF3"/>'
    for _, mp, _ in districts:
        for g in getattr(mp, 'geoms', [mp]): s += '<path d="M' + "L".join(f"{X(x)} {Y(y)}" for x, y in g.exterior.coords) + 'Z" fill="#fff" stroke="#B9C8DA" stroke-width="0.008"/>'
    for r in rows: s += f'<circle cx="{X(r["lng"])}" cy="{Y(r["lat"])}" r="0.03" fill="{col[r["zone"]]}"/>'
    for h in hospitals:
        if h["tier"] <= 3: s += f'<circle cx="{X(h["lng"])}" cy="{Y(h["lat"])}" r="0.05" fill="none" stroke="#0B1F3A" stroke-width="0.015"/>'
    s += f'<text x="{76.1*k:.2f}" y="-13.55" font-size="0.22" fill="#0B1F3A">{title}</text>'
    for i, (z, c) in enumerate(col.items()):
        s += f'<circle cx="{76.2*k:.2f}" cy="{-13.2 + i * 0.25}" r="0.07" fill="{c}"/><text x="{76.4*k:.2f}" y="{-13.15 + i * 0.25}" font-size="0.18" fill="#0B1F3A">{z}</text>'
    open(ROOT / "analysis/trauma_gap_map.svg", "w").write(s + "</svg>")

if __name__ == "__main__":
    main()
