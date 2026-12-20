// Raksha Route ranking engine. Pure functions: no network, no AI, no storage.
// Rule is exactly SPEC.md "Ranking rule". Returns KEYS only; the UI translates.

const EARTH_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;

// Straight-line distance between two {lat,lng} points, in km.
export function haversineKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

// SPEC.md ETA: roads are ~1.4x longer than straight line, 40 km/h average.
export function estimateMinutes(km) {
  return (km * 1.4) / 40 * 60;
}

const round1 = (n) => Math.round(n * 10) / 10;

// Order: fewest minutes, then lower tier number, then name (so ties are stable).
const byNearest = (a, b) =>
  a.minutes - b.minutes || a.tier - b.tier || a.name.localeCompare(b.name);

export function rank(userLoc, hospitals, options = {}) {
  const { budgetMinutes = 30, rangeMinutes = 60, etaByHospitalId = {} } = options;

  const scored = hospitals
    // A hospital without usable coordinates must never be recommended.
    .filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng))
    .map((h) => {
      const km = haversineKm(userLoc, h);
      const road = etaByHospitalId[h.id];
      const hasRoad = Number.isFinite(road);
      const minutes = round1(hasRoad ? road : estimateMinutes(km));
      return {
        id: h.id,
        name: h.name,
        tier: h.tier,
        km: round1(km),
        minutes,
        etaSource: hasRoad ? "road" : "estimated",
        // Golden-hour window as a key: inside the 30-min budget, inside the 60-min range, or beyond.
        window: minutes <= budgetMinutes ? "budget" : minutes <= rangeMinutes ? "range" : "beyond",
      };
    })
    .sort(byNearest);

  const nearestAny = scored[0] ?? null; // reference line, any tier, any distance
  const capable = scored.filter((h) => h.tier <= 3);

  let zone = "gap";
  let primary = null;

  // Rule 1: a T1/T2 hospital inside the budget.
  const trauma = scored.find((h) => h.tier <= 2 && h.minutes <= budgetMinutes);
  if (trauma) {
    primary = trauma;
    zone = nearestAny.tier <= 2 ? "ok" : "bypass";
  } else {
    // Rule 2: any T1-T3 hospital inside the range -> stabilisation only.
    const stab = capable.find((h) => h.minutes <= rangeMinutes);
    if (stab) {
      primary = stab;
      zone = "stabilise";
    }
    // Rule 3: otherwise zone stays "gap" and primary stays null.
  }

  // Alternate: nearest other T1-T3, shown only if >= 5 min closer than primary.
  let alternate = null;
  if (primary) {
    const other = capable.find((h) => h.id !== primary.id);
    if (other && other.minutes <= primary.minutes - 5) alternate = other;
  }

  // Display list (does not change the rule): primary first; then the nearest T1/T2 in range (so the
  // trauma centre is always visible next to a stabilisation hospital); then fill up to 3 with nearest T1-T3.
  const shortlist = [];
  if (primary) {
    const inRange = capable.filter((h) => h.id !== primary.id && h.minutes <= rangeMinutes);
    const trauma2 = primary.tier <= 2 ? null : inRange.find((h) => h.tier <= 2);
    shortlist.push(primary);
    if (trauma2) shortlist.push(trauma2);
    for (const h of inRange) if (shortlist.length < 3 && !shortlist.includes(h)) shortlist.push(h);
  }

  return {
    zone,
    primary,
    alternate,
    options: shortlist,
    nearestAny,
    etaSource: primary ? primary.etaSource : nearestAny?.etaSource ?? "estimated",
  };
}
