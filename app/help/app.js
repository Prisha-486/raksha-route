import { rank, haversineKm } from "../src/engine/rank.js";
import { T } from "./i18n.js";
import { buildLocalMap, buildOverview, compass } from "./offlinemap.js";

const $ = (id) => document.getElementById(id);
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const S = { lang: (navigator.language || "en").startsWith("ta") ? "ta" : "en", list: [], byId: {}, districts: [], highways: [], loc: null, result: null, zoom: 1, speaking: false, fromLink: false };
const t = (k) => T[S.lang][k];
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(k)); return e; };
const tidy = (n) => n.replace(/\s*,\s*/g, ", ").replace(/\s+(TN|NK)\.?$/i, "").trim();   // names come from NK-48 with odd spacing
const bearing = (a, b) => { const p = Math.PI / 180, y = Math.sin((b.lng - a.lng) * p) * Math.cos(b.lat * p), x = Math.cos(a.lat * p) * Math.sin(b.lat * p) - Math.sin(a.lat * p) * Math.cos(b.lat * p) * Math.cos((b.lng - a.lng) * p); return (Math.atan2(y, x) / p + 360) % 360; };
const mapArgs = (loc, options, nearestAny, zoom) => ({ districts: S.districts, highways: S.highways, hospitals: { list: S.list, byId: S.byId }, loc, options, nearestAny, zoom, labels: { you: S.fromLink ? t("accident") : t("you") } });

// ---------- results ----------
function row(o, i, kind) {
  const f = S.byId[o.id], best = i === 0 && kind !== "closest", li = h("li", "opt" + (best ? " best" : ""));
  li.append(h("span", "badge t" + o.tier, kind === "closest" ? "?" : String(i + 1)));
  const body = h("div");
  body.append(h("div", "role", kind === "closest" ? t("closest") : best ? t("best") : t("also")), h("h3", "", tidy(o.name)), h("div", "chip t" + o.tier, t("t" + o.tier)));
  body.append(h("div", "eta", h("strong", "", String(Math.round(o.minutes))), h("span", "", `${t("min")} ${t(o.etaSource === "road" ? "road" : "est")}`), h("span", "", `${o.km} ${t("km")} ${compass(S.loc, f)}`)));
  if (kind !== "closest" || o.tier <= 3) {
    const fill = h("i", "w-" + o.window); fill.style.width = Math.min(100, (o.minutes / 60) * 100) + "%";
    body.append(h("div", "ghwrap", h("div", "gh", fill, h("s")), h("div", "ghcap", t("w_" + o.window))));
  }
  const g = h("button", "tool", t("guide")); g.onclick = () => startGuide(o);
  const a = h("a", "dir", t("dir"), h("small", "", `(${t("dirnote")})`)); a.href = `https://www.google.com/maps/dir/?api=1&destination=${f.lat},${f.lng}`; a.target = "_blank"; a.rel = "noopener";
  body.append(h("div", "tools", g, a)); li.append(body); return li;
}

function renderResults() {
  const r = S.result, panel = $("panel"); panel.replaceChildren(); if (!r) return;
  const zk = r.zone === "gap" ? "gap" : r.zone === "stabilise" ? "stabilise" : "bypass";
  panel.append(h("div", "zone " + zk, h("h2", "", t(zk))));
  const tools = h("div", "tools");
  if ("speechSynthesis" in window) {
    const lb = h("button", "tool" + (S.speaking ? " on" : ""), S.speaking ? t("stopv") : "\u{1F50A} " + t("listen")); lb.onclick = () => (S.speaking ? stopSpeech() : speak());
    tools.append(lb);
  }
  const sh = h("button", "tool", S.copied ? t("copied") : t("share")); sh.onclick = shareLocation; tools.append(sh);
  panel.append(tools, h("p", "vnote", S.noVoice ? t("novoice") : t("sharenote")));
  panel.append(h("p", "golden", h("b", "", t("golden_t")), t("golden_s")));
  const ul = h("ul", "opts"); r.options.forEach((o, i) => ul.append(row(o, i)));
  const n = r.nearestAny; if (n && !r.options.some((o) => o.id === n.id)) ul.append(row(n, r.options.length, "closest"));
  panel.append(ul);
}
function renderMap() { if (S.loc && S.result) $("map").innerHTML = buildLocalMap(mapArgs(S.loc, S.result.options, S.result.nearestAny, S.zoom)); }

// ---------- voice (the device's own speech engine; works offline wherever the voice is installed) ----------
const voiceFor = (lang, vs) => vs.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang))        // Android reports "ta_IN"
  || (lang === "ta" ? vs.find((v) => /tamil|தமிழ்|valluvar|pallavi/i.test(v.name)) : null);
async function loadVoices() {             // browsers fill the voice list late; wait for it (max 1.2 s)
  const v = speechSynthesis.getVoices(); if (v.length) return v;
  return new Promise((res) => { const f = () => res(speechSynthesis.getVoices()); speechSynthesis.addEventListener("voiceschanged", f, { once: true }); setTimeout(f, 1200); });
}
function parts(lang) {                    // Tamil sentences by a Tamil voice; the English hospital name by an English voice
  const tt = T[lang], r = S.result, o = r.options[0], zk = r.zone === "gap" ? "gap" : r.zone === "stabilise" ? "stabilise" : "bypass";
  if (!o) return [{ lang, text: tt.say_gap }];
  return [{ lang, text: tt[zk] }, { lang: "en", text: tidy(o.name) },
    { lang, text: `${Math.round(o.minutes)} ${tt.say_min}, ${o.km} ${tt.say_km}, ${tt.dirs[DIRS.indexOf(compass(S.loc, S.byId[o.id]))]}. ${tt.say_end}` }];
}
async function speak() {
  if (!("speechSynthesis" in window) || !S.result) return;
  speechSynthesis.cancel(); S.speaking = true; renderResults();
  const vs = await loadVoices();
  const want = S.lang;                                                                    // the voice speaks the screen language
  const lang = want === "ta" && vs.length && !voiceFor("ta", vs) ? "en" : want;          // no Tamil voice installed: say so and speak English
  S.noVoice = lang !== want;
  const segs = parts(lang);
  segs.forEach((g, i) => {
    const u = new SpeechSynthesisUtterance(g.text); u.lang = g.lang === "ta" ? "ta-IN" : "en-IN"; u.rate = 0.95;
    const v = voiceFor(g.lang, vs); if (v) u.voice = v;
    if (i === segs.length - 1) u.onend = u.onerror = () => { S.speaking = false; renderResults(); };
    speechSynthesis.speak(u);
  });
  renderResults();
}
function stopSpeech() { speechSynthesis?.cancel(); S.speaking = false; renderResults(); }

// ---------- share: lets a helper or crew open the same page at the accident location ----------
async function shareLocation() {
  const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("lat", S.loc.lat.toFixed(5)); u.searchParams.set("lng", S.loc.lng.toFixed(5));
  const text = `${t("sharetxt")}: https://maps.google.com/?q=${S.loc.lat.toFixed(5)},${S.loc.lng.toFixed(5)}\n${u}`;
  try { if (navigator.share) return await navigator.share({ text }); await navigator.clipboard.writeText(text); S.copied = true; renderResults(); setTimeout(() => { S.copied = false; renderResults(); }, 2500); } catch { /* user cancelled */ }
}

// ---------- offline guide: GPS + compass, no internet needed ----------
let G = null, watchId = null, heading = null;
const onOrient = (e) => { const hd = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (hd != null && !isNaN(hd)) { heading = (hd + 360) % 360; renderGuide(); } };
async function startGuide(o) {
  stopSpeech(); G = { o, f: S.byId[o.id], pos: S.loc, gps: null, lastMap: 0 }; heading = null;
  $("guide").hidden = false; $("gname").textContent = tidy(o.name); $("gclose").textContent = t("gclose"); $("gnote").textContent = t("gnote"); renderGuide(true);
  if (navigator.geolocation) watchId = navigator.geolocation.watchPosition((p) => { G.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    if (p.coords.speed > 1 && Number.isFinite(p.coords.heading)) G.gps = p.coords.heading; renderGuide(); }, () => {}, { enableHighAccuracy: true, maximumAge: 2000 });
  try { if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== "granted") return;
    addEventListener("deviceorientationabsolute", onOrient, true); addEventListener("deviceorientation", onOrient, true); } catch { /* no compass */ }
}
function renderGuide(force) {
  if (!G) return; const km = haversineKm(G.pos, G.f), b = bearing(G.pos, G.f), face = heading ?? G.gps;
  $("arrowg").style.transform = `rotate(${Math.round(b - (face ?? 0))}deg)`;
  $("gkm").textContent = `${km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " " + t("km")}`; $("gdir").textContent = `${T[S.lang].dirs[DIRS.indexOf(compass(G.pos, G.f))]} · ${t("gleft")}`;
  $("gstatus").textContent = km < 0.15 ? t("gclosein") : face == null ? t("nocompass") : "";
  if (force || Date.now() - G.lastMap > 1500) { G.lastMap = Date.now(); $("gmap").innerHTML = buildLocalMap(mapArgs(G.pos, [G.o], null, 1)); }
}
function closeGuide() { G = null; if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; removeEventListener("deviceorientationabsolute", onOrient, true); removeEventListener("deviceorientation", onOrient, true); $("guide").hidden = true; }

// ---------- app flow ----------
function applyLang() {
  document.documentElement.lang = S.lang;
  document.querySelectorAll("[data-i]").forEach((e) => (e.textContent = t(e.dataset.i === "mapcap" ? "mapcap2" : e.dataset.i)));
  document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.l === S.lang));
  $("back").textContent = "\u2190 " + t("back"); $("offline").textContent = t("offline"); $("offline").hidden = navigator.onLine;
  if (S.list.length) $("mapped").textContent = t("mapped").replace("{n}", S.list.length).replace("{m}", S.list.filter((x) => x.tier <= 3).length);
  const sel = $("dist"); if (sel.options.length) sel.options[0].text = t("pick");
  if (G) { $("gclose").textContent = t("gclose"); $("gnote").textContent = t("gnote"); renderGuide(true); }
  renderResults(); renderMap();
}
function view(v) { $("home").hidden = v !== "home"; $("results").hidden = v !== "results"; $("callbar").hidden = v !== "results"; $("back").hidden = v !== "results"; window.scrollTo(0, 0); }

function go(point, auto) {
  S.loc = point; S.zoom = 1; S.result = rank(point, S.list); view("results"); renderResults(); renderMap(); refine(point);
  if (auto) speak();
}
async function refine(point) {        // backend: road minutes from /api/eta, same rule; silent fallback to estimates
  try {
    const cand = S.list.filter((x) => x.tier <= 3).map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, d: Math.hypot(x.lat - point.lat, x.lng - point.lng) })).sort((a, b) => a.d - b.d).slice(0, 8);
    const n = S.result.nearestAny; if (n && !cand.some((c) => c.id === n.id)) cand.push(S.byId[n.id]);
    const r = await fetch("/api/eta", { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(6000), body: JSON.stringify({ origin: point, hospitals: cand.map(({ id, lat, lng }) => ({ id, lat, lng })) }) });
    if (!r.ok || point !== S.loc) return; S.result = rank(point, S.list, { etaByHospitalId: (await r.json()).minutes }); renderResults(); renderMap();
  } catch { /* offline or no backend */ }
}
function locate() {
  $("status").textContent = t("locating");
  if (!navigator.geolocation) return chooseDistrict();
  navigator.geolocation.getCurrentPosition((p) => { $("status").textContent = ""; go({ lat: p.coords.latitude, lng: p.coords.longitude }, true); }, chooseDistrict, { timeout: 8000, enableHighAccuracy: true });
}
function chooseDistrict() { $("status").textContent = t("denied"); $("dist").hidden = false; $("dist").focus(); }
function fillDistricts() {
  const by = {}; for (const x of S.list) (by[x.district] ??= []).push(x);
  const sel = $("dist"); sel.replaceChildren(new Option(t("pick"), "")); for (const d of Object.keys(by).sort()) sel.add(new Option(d, d));
  sel.onchange = () => { const g = by[sel.value]; if (!g) return; const mid = (k) => g.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(g.length / 2)]; go({ lat: mid("lat"), lng: mid("lng") }, true); };
}
async function start() {
  applyLang();
  const j = (u) => fetch(u).then((r) => r.json());
  const [list, d, hw] = await Promise.all([j("../public/hospitals.json"), j("../public/tn_districts.json"), j("../public/tn_highways_ne.json").catch(() => ({ lines: [] }))]);
  S.list = list; S.byId = Object.fromEntries(list.map((x) => [x.id, x])); S.districts = d.districts; S.highways = hw.lines;
  $("overview").innerHTML = buildOverview({ districts: S.districts, hospitals: { list } }); fillDistricts(); applyLang();
  const q = new URLSearchParams(location.search);                    // ?lat=..&lng=.. is for testing and demos only
  if (q.get("lat") && q.get("lng")) { S.fromLink = true; go({ lat: +q.get("lat"), lng: +q.get("lng") }); }
}
$("find").onclick = locate; $("distbtn").onclick = chooseDistrict; $("back").onclick = () => { stopSpeech(); view("home"); }; $("gclose").onclick = closeGuide;
$("zin").onclick = () => { S.zoom = Math.min(8, S.zoom * 1.6); renderMap(); }; $("zout").onclick = () => { S.zoom = Math.max(0.5, S.zoom / 1.6); renderMap(); };
document.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { S.lang = b.dataset.l; stopSpeech(); applyLang(); }));
addEventListener("online", applyLang); addEventListener("offline", applyLang);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
start();
