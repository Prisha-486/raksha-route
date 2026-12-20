// Offline map: pure functions that return SVG strings. No tiles, no network, no libraries.
// Basemap = simplified Tamil Nadu district boundaries (app/public/tn_districts.json).
const KM_LAT = 110.57, KM_LNG = 111.32;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const C = { sea: "#E3EAF3", land: "#FFFFFF", edge: "#B9C8DA", ring: "#8FA6BF", ink: "#0B1F3A", mute: "#5B7189", user: "#1D4ED8", t1: "#0B5F58", t2: "#2A8C82", t4: "#9AA9BA" };
export const TIER_FILL = { 1: C.t1, 2: C.t2, 3: "#FFFFFF", 4: C.t4 };
const CITIES = [["Chennai", 13.083, 80.271], ["Coimbatore", 11.017, 76.956], ["Madurai", 9.925, 78.120], ["Tiruchirappalli", 10.790, 78.705],
  ["Salem", 11.664, 78.146], ["Tirunelveli", 8.714, 77.757], ["Vellore", 12.917, 79.133], ["Erode", 11.341, 77.717], ["Thanjavur", 10.787, 79.138],
  ["Tiruppur", 11.109, 77.341], ["Thoothukudi", 8.764, 78.135], ["Cuddalore", 11.748, 79.771], ["Hosur", 12.741, 77.825], ["Nagercoil", 8.183, 77.412],
  ["Dindigul", 10.367, 77.980], ["Krishnagiri", 12.527, 78.214], ["Kanchipuram", 12.834, 79.704], ["Pollachi", 10.658, 77.008], ["Ooty", 11.410, 76.695]];

export function compass(from, to) {
  const dy = (to.lat - from.lat) * KM_LAT, dx = (to.lng - from.lng) * KM_LNG * Math.cos((from.lat * Math.PI) / 180);
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 / 45) % 8];
}
const label = (x, y, size, fill, text, u, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" ${extra} fill="#fff" stroke="#fff" stroke-width="${f1(3.5 * u)}" stroke-linejoin="round">${text}</text><text x="${x}" y="${y}" font-size="${size}" ${extra} fill="${fill}">${text}</text>`;
const f1 = (n) => Math.round(n * 100) / 100;
const niceStep = (x) => [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s >= x) ?? 100;

function pathOf(districts, proj, inView) {
  let d = "";
  for (const dist of districts) for (const ring of dist.r) {
    const pts = ring.map(proj);
    if (!inView(pts)) continue;                       // skip rings fully outside the view (speed)
    d += "M" + pts.map((p) => f1(p[0]) + " " + f1(p[1])).join("L") + "Z";
  }
  return d;
}

// Zoomed, user-centred map for the results screen. Units are km relative to the user.
export function buildLocalMap({ districts, hospitals, loc, options, nearestAny, zoom = 1, labels, highways = [] }) {
  const cosL = Math.cos((loc.lat * Math.PI) / 180);
  const proj = (p) => [(p[0] - loc.lng) * KM_LNG * cosL, -(p[1] - loc.lat) * KM_LAT];
  const km = (h) => proj([h.lng, h.lat]);
  const shown = options.map((o) => ({ ...o, ...hospitals.byId[o.id] , tier: o.tier }));
  const extra = nearestAny && !options.some((o) => o.id === nearestAny.id) ? { ...nearestAny, ...hospitals.byId[nearestAny.id] } : null;
  const pts = [[0, 0], ...shown.map(km), ...(extra ? [km(extra)] : [])];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, AR = 1.25;
  const H = (Math.max((Math.max(...ys) - Math.min(...ys)) / 2, (Math.max(...xs) - Math.min(...xs)) / 2 / AR, 2.5) * 1.5) / zoom, W = H * AR;
  const u = H / 190;                                   // ~1 screen pixel in km units
  const inView = (ps) => { const x = ps.map((p) => p[0]), y = ps.map((p) => p[1]);
    return Math.max(...x) > cx - W && Math.min(...x) < cx + W && Math.max(...y) > cy - H && Math.min(...y) < cy + H; };
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(cx - W)} ${f1(cy - H)} ${f1(2 * W)} ${f1(2 * H)}" preserveAspectRatio="xMidYMid slice" font-family="Atkinson Hyperlegible, system-ui, sans-serif">`;
  s += `<rect x="${f1(cx - W)}" y="${f1(cy - H)}" width="${f1(2 * W)}" height="${f1(2 * H)}" fill="${C.sea}"/>`;
  s += `<path d="${pathOf(districts, proj, inView)}" fill="${C.land}" stroke="${C.edge}" stroke-width="${f1(1.2 * u)}" stroke-linejoin="round"/>`;
  for (const ln of highways) {                                                      // major roads (coarse), drawn as casing + line
    const ps = ln.c.map(proj); if (!inView(ps)) continue;
    const d = "M" + ps.map((p) => f1(p[0]) + " " + f1(p[1])).join("L");
    s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${f1(5 * u)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#8DA2BA" stroke-width="${f1(2.6 * u)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  const step = niceStep(H / 2.6);                      // distance rings from the user
  for (let r = step; r < H * 1.7; r += step) {
    s += `<circle r="${r}" fill="none" stroke="${C.ring}" stroke-width="${f1(1.2 * u)}" stroke-dasharray="${f1(5 * u)} ${f1(5 * u)}"/>`;
    s += label(f1(r * 0.82), f1(-r * 0.57), f1(11 * u), C.mute, `${r} km`, u);
  }
  for (const [name, la, ln] of CITIES) { const p = proj([ln, la]); if (Math.abs(p[0] - cx) > W || Math.abs(p[1] - cy) > H) continue;
    s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(2.5 * u)}" fill="${C.mute}"/>${label(f1(p[0] + 5 * u), f1(p[1] + 4 * u), f1(11 * u), C.mute, name, u)}`; }
  const used = new Set([...shown.map((o) => o.id), extra?.id]);
  let n = 0;
  for (const h of hospitals.list) { if (used.has(h.id) || n > 250) continue; const p = km(h);
    if (Math.abs(p[0] - cx) > W || Math.abs(p[1] - cy) > H) continue; n++;
    s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1((h.tier <= 3 ? 4.5 : 3) * u)}" fill="${h.tier === 3 ? "#fff" : TIER_FILL[h.tier]}" stroke="${h.tier <= 3 ? C.t2 : "#fff"}" stroke-width="${f1(1.5 * u)}"/>`; }
  shown.forEach((o, i) => { const p = km(o), big = i === 0;                       // routes: straight lines, drawn under the pins
    s += `<line x1="0" y1="0" x2="${f1(p[0])}" y2="${f1(p[1])}" stroke="${C.ink}" stroke-opacity="${big ? 0.8 : 0.45}" stroke-width="${f1((big ? 2.5 : 1.8) * u)}"${big ? "" : ` stroke-dasharray="${f1(7 * u)} ${f1(6 * u)}"`}/>`; });
  if (extra) { const p = km(extra);
    s += `<g><title>${esc(extra.name)}</title><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(11 * u)}" fill="${C.t4}" stroke="#fff" stroke-width="${f1(2.5 * u)}"/><text x="${f1(p[0])}" y="${f1(p[1] + 5 * u)}" text-anchor="middle" font-size="${f1(14 * u)}" font-weight="700" fill="#fff">?</text></g>`; }
  shown.forEach((o, i) => { const p = km(o), t3 = o.tier === 3;
    s += `<g><title>${esc(o.name)}</title><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(15 * u)}" fill="${TIER_FILL[o.tier]}" stroke="${t3 ? C.t2 : "#fff"}" stroke-width="${f1(3 * u)}"/><text x="${f1(p[0])}" y="${f1(p[1] + 6 * u)}" text-anchor="middle" font-size="${f1(17 * u)}" font-weight="700" fill="${t3 ? C.t1 : "#fff"}">${i + 1}</text></g>`; });
  s += `<circle class="pulse" r="${f1(16 * u)}" fill="${C.user}" fill-opacity=".22"/><circle r="${f1(7.5 * u)}" fill="${C.user}" stroke="#fff" stroke-width="${f1(2.8 * u)}"/>`;
  s += label(0, f1(25 * u), f1(12 * u), C.user, esc(labels?.you ?? "You"), u, 'text-anchor="middle" font-weight="700"');
  const bx = cx - W + 0.05 * W * 2, by = cy + H - 0.09 * H * 2;                    // scale bar
  s += `<g stroke="${C.ink}" stroke-width="${f1(2.5 * u)}"><line x1="${f1(bx)}" y1="${f1(by)}" x2="${f1(bx + step)}" y2="${f1(by)}"/></g>${label(f1(bx), f1(by - 5 * u), f1(11 * u), C.ink, `${step} km`, u)}`;
  return s + "</svg>";
}

// Home-screen hero: all of Tamil Nadu with every mapped hospital.
export function buildOverview({ districts, hospitals }) {
  const k = Math.cos((10.8 * Math.PI) / 180), proj = (p) => [p[0] * k, -p[1]];
  const x0 = 76.0 * k, x1 = 80.5 * k, y0 = -13.7, y1 = -7.9;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(x0)} ${y0} ${f1(x1 - x0)} ${f1(y1 - y0)}" preserveAspectRatio="xMidYMid meet" role="img">`;
  s += `<path d="${pathOf(districts, proj, () => true)}" fill="${C.land}" stroke="${C.edge}" stroke-width="0.008" stroke-linejoin="round"/>`;
  for (const t of [4, 3, 2, 1]) for (const h of hospitals.list) { if (h.tier !== t) continue; const p = proj([h.lng, h.lat]);
    s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${t === 4 ? 0.022 : 0.05}" fill="${t === 3 ? "#fff" : TIER_FILL[t]}" fill-opacity="${t === 4 ? 0.55 : 1}" stroke="${t === 4 ? "none" : t === 3 ? C.t2 : "#fff"}" stroke-width="${t === 3 ? 0.02 : 0.012}"/>`; }
  return s + "</svg>";
}
