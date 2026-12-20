"""Raksha Route hospital pipeline.
Reads data/raw/nk48.csv + data/raw/taei_annexure.csv, writes
data/processed/hospitals.csv, app/public/hospitals.json, needs_review.csv.
No geocoding: NK-48 already has coordinates; we only VALIDATE them.
Tiers come from pipeline/tier_rules.json (provisional), never from code guesses."""
import json, re, statistics, math
from pathlib import Path
import pandas as pd
from rapidfuzz import fuzz

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data/raw", ROOT / "data/processed"
NK_DATE = "2026-12-18"          # export date in the file name (not a clinical verification date)
TN_BOX = (8.0, 13.6, 76.2, 80.4)  # rough Tamil Nadu lat/lng box
OUT_OF_STATE = ["wayanad", "bangalore", "bengaluru", "karaikal", "pondicherry", "puducherry"]
rules = json.loads((ROOT / "pipeline/tier_rules.json").read_text())

def km(a, b):
    p = math.pi / 180
    h = math.sin((b[0]-a[0])*p/2)**2 + math.cos(a[0]*p)*math.cos(b[0]*p)*math.sin((b[1]-a[1])*p/2)**2
    return 12742 * math.asin(math.sqrt(h))

SALVAGE = re.compile(r"^\s*(-?\d{1,3}\.\d+)\s*[.']?\s*[NEC]?\s*'?\s*\.?\s*$")
def num(x):
    x = str(x)
    try: return float(x.strip())
    except ValueError: pass
    m = SALVAGE.match(x)           # e.g. "13.014669'" or "12.93186 N": only marker characters removed
    return float(m.group(1)) if m else None
def is_dirty(x):
    try: float(str(x).strip()); return False
    except ValueError: return True

DISTRICT_FIX = {"chengalpet": "Chengalpattu", "chengalpattu": "Chengalpattu"}
def clean_district(d):
    d = re.sub(r"\s+", " ", str(d)).strip()
    return DISTRICT_FIX.get(d.lower(), d.title())

# ---------- NK-48 ----------
nk = pd.read_csv(RAW / "nk48.csv", dtype=str).fillna("")
nk["district"] = nk["district"].map(clean_district)
nk["ownership"] = nk["directorate"].str.strip().str.lower().map({"govt": "Government", "pvt": "Private"})
nk["lat"], nk["lng"] = nk["latitude"].map(num), nk["longitude"].map(num)
nk["cleaned"] = nk["latitude"].map(is_dirty) | nk["longitude"].map(is_dirty)
nk["dup_code"] = nk.duplicated("entity_code", keep=False)

def in_box(r): return pd.notna(r.lat) and pd.notna(r.lng) and TN_BOX[0] <= r.lat <= TN_BOX[1] and TN_BOX[2] <= r.lng <= TN_BOX[3]
nk["in_box"] = nk.apply(in_box, axis=1)
med = {}
for d, g in nk[nk.in_box].groupby("district"):
    med[d] = (statistics.median(g.lat), statistics.median(g.lng))

def status(r):
    n = r.hospital_name.lower()
    if "hospital closed" in (r.latitude + r.longitude).lower() or "closed" in n: return "excluded_closed"
    if any(s in n for s in OUT_OF_STATE): return "excluded_out_of_state"
    if pd.isna(r.lat) or pd.isna(r.lng): return "excluded_no_usable_coordinates"
    if not r.in_box: return "excluded_outside_tn_box"
    if r.dup_code: return "excluded_duplicate_code"
    if r.district in med and km((r.lat, r.lng), med[r.district]) > 60: return "excluded_far_from_district"
    return "ok"
nk["location_status"] = nk.apply(status, axis=1)

# ---------- TAEI match (name based, never auto-confirmed) ----------
STOP = r"\b(government|govt|gov|hospital|hosp|district|headquarters|head quarters|hq|hqh|dhq|taluk|medical college|med coll|college|general|gen|the|tn|nk|and|dist)\b"
def norm(s):
    s = re.sub(STOP, " ", s.lower()); s = re.sub(r"[^a-z ]", " ", s)
    s = s.replace("kk", "k").replace("tt", "t").replace("thir", "tir")
    return re.sub(r"\s+", " ", s).strip()
govt = nk[nk.ownership == "Government"].copy(); govt["n"] = govt.hospital_name.map(norm)
tae = pd.read_csv(RAW / "taei_annexure.csv", dtype=str, encoding="utf-8-sig").fillna("")
tae.columns = ["s_no", "name", "type", "district", "pdf_page", "notes", "source"]
tae["type"] = tae["type"].str.strip()
lv = pd.read_csv(ROOT / "pipeline/taei_explicit_levels.csv", dtype=str)
lvmap = dict(zip(lv.taei_s_no, lv.explicit_level))     # keyed by order row number, so a keyword can never hit the wrong row
extra = pd.read_csv(ROOT / "pipeline/taei_para2_extra.csv", dtype=str).fillna("")   # hospitals named only in para 2 of the order
extra.columns = tae.columns
tae = pd.concat([tae, extra], ignore_index=True)

rows = []
for _, t in tae.iterrows():
    tt = set(norm(t["name"]).split())
    hits = [r for r in govt.itertuples() if tt and tt <= set(r.n.split()) and len(set(r.n.split()) - tt) <= 1]
    unique = len(hits) == 1
    explicit = lvmap.get(t.s_no, "")
    cand = "; ".join(f"{r.id}:{r.hospital_name}" for r in hits[:3])
    rows.append(dict(taei_s_no=t.s_no, taei_name=t["name"], taei_type=t["type"], taei_explicit_level=explicit,
                     nk48_id=hits[0].id if unique else "", n_candidates=len(hits), candidates=cand, score="",
                     match_status="probable" if unique else "needs_review", source=t.source))
match = pd.DataFrame(rows)
# Human-confirmed matches (pipeline/manual_matches.csv) override the automatic result.
man = pd.read_csv(ROOT / "pipeline/manual_matches.csv", dtype=str)
for m in man.itertuples():
    i = match.index[match.taei_s_no == m.taei_s_no]
    match.loc[i, ["nk48_id", "match_status"]] = [m.nk48_id, "manual_confirmed"]
nk_name = nk.set_index("id")["hospital_name"]
match["nk48_name"] = match.nk48_id.map(nk_name).fillna("")
match.to_csv(OUT / "taei_match.csv", index=False)
match[match.match_status == "needs_review"].to_csv(OUT / "needs_review.csv", index=False)
prob = match[match.match_status.isin(["probable", "manual_confirmed"])].set_index("nk48_id")

# ---------- Tier (only from tier_rules.json) ----------
def tier_for(r):
    ev = {"taei_type": prob.taei_type.get(r.id), "nk48_level": r.level, "ownership": r.ownership}
    for rule in rules["rules"]:
        if all(ev.get(k) in v for k, v in rule["when"].items()): return rule["tier"], rule["basis"]
    return rules["default"]["tier"], rules["default"]["basis"]
nk[["tier", "tier_basis"]] = nk.apply(lambda r: pd.Series(tier_for(r)), axis=1)
nk["taei_listed"] = nk.id.isin(prob.index)
nk["taei_type"] = nk.id.map(prob.taei_type).fillna("")
nk["taei_explicit_level"] = nk.id.map(prob.taei_explicit_level).fillna("")

h = pd.DataFrame(dict(
    id=nk.id, name=nk.hospital_name.str.replace(r"\s+(TN|NK)\.?$", "", regex=True).str.strip(), district=nk.district,
    ownership=nk.ownership, lat=nk.lat, lng=nk.lng, tier=nk.tier, tier_basis=nk.tier_basis,
    taei_listed=nk.taei_listed, taei_type=nk.taei_type, taei_explicit_level=nk.taei_explicit_level,
    nk48_level=nk.level, source=f"NK-48 CSV export {NK_DATE}, id " + nk.id + "; TAEI G.O.(Ms) No.41 05.02.2020 where listed",
    coordinate_confidence=nk.cleaned.map({True: "cleaned_from_dirty_text", False: "source_unverified"}), location_status=nk.location_status, last_verified="not verified"))
h.to_csv(OUT / "hospitals_all.csv", index=False)
use = h[h.location_status == "ok"]
use.to_csv(OUT / "hospitals.csv", index=False)
(ROOT / "app/public/hospitals.json").write_text(json.dumps(use.where(use.notna(), None).to_dict("records"), ensure_ascii=False))

print("NK-48 rows:", len(nk))
print("location_status:", nk.location_status.value_counts().to_dict())
print("TAEI rows:", len(tae), "| probable:", (match.match_status == "probable").sum(), "| needs review:", (match.match_status == "needs_review").sum())
print("cleaned-from-dirty-text coordinates used:", int(((nk.location_status=="ok")&nk.cleaned).sum()))
print("Used in app (location ok):", len(use))
print("tier counts (app set):", use.tier.value_counts().sort_index().to_dict())
print("ASSUMPTIONS: tiers PROVISIONAL (pipeline/tier_rules.json); coordinates source_unverified; TAEI match = name-based 'probable', not confirmed.")
