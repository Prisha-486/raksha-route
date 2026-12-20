// Vercel serverless function: road minutes from one origin to up to 10 hospitals.
// The OpenRouteService key lives ONLY in the ORS_API_KEY environment variable (never in code).
// Locations are forwarded for this one request and are not logged or stored.
const ORS = "https://api.openrouteservice.org/v2/matrix/driving-car";
const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = process.env.ORS_API_KEY;
  if (!key) return res.status(503).json({ error: "ETA service not configured" });
  const { origin, hospitals } = req.body || {};
  if (!ok(origin) || !Array.isArray(hospitals) || hospitals.length < 1 || hospitals.length > 10 ||
      !hospitals.every((h) => ok(h) && typeof h.id === "string")) {
    return res.status(400).json({ error: "Bad request" });
  }
  try {
    const r = await fetch(ORS, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        locations: [[origin.lng, origin.lat], ...hospitals.map((h) => [h.lng, h.lat])],
        sources: [0], destinations: hospitals.map((_, i) => i + 1), metrics: ["duration"],
      }),
    });
    if (!r.ok) return res.status(502).json({ error: "Routing service error" });
    const d = await r.json();
    const minutes = {};
    hospitals.forEach((h, i) => {
      const sec = d.durations?.[0]?.[i];
      if (Number.isFinite(sec)) minutes[h.id] = Math.round(sec / 6) / 10; // seconds -> minutes, 1 decimal
    });
    return res.status(200).json({ minutes });
  } catch {
    return res.status(502).json({ error: "Routing service unreachable" });
  }
}
