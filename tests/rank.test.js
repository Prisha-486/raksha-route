import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { rank, haversineKm, estimateMinutes } from "../app/src/engine/rank.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url)));

describe("rank: shared fixtures (also reused by the Python parity test)", () => {
  for (const c of fx.cases) {
    it(c.name, () => {
      const r = rank(fx.user, c.hospitals);
      expect(r.zone).toBe(c.expect.zone);
      expect(r.primary?.id ?? null).toBe(c.expect.primaryId);
      expect(r.alternate?.id ?? null).toBe(c.expect.alternateId);
    });
  }
});

describe("rank: other behaviour", () => {
  it("6 road ETA overrides the estimate and flips the zone", () => {
    const hs = [
      { id: "a", name: "Synthetic Clinic", tier: 4, lat: 13.05, lng: 80.0 },
      { id: "b", name: "Synthetic T1", tier: 1, lat: 13.2, lng: 80.0 } ]; // ~47 min estimated
    expect(rank(fx.user, hs).zone).toBe("stabilise"); // 47 min estimated: beyond budget, inside range
    const r = rank(fx.user, hs, { etaByHospitalId: { b: 20 } });
    expect(r.zone).toBe("bypass");
    expect(r.primary.minutes).toBe(20);
    expect(r.etaSource).toBe("road");
  });
  it("gap still returns nearestAny as a reference", () => {
    const r = rank(fx.user, [{ id: "a", name: "X", tier: 4, lat: 13.05, lng: 80 }]);
    expect(r.zone).toBe("gap");
    expect(r.nearestAny.id).toBe("a");
  });
  it("hospitals without coordinates are never recommended", () => {
    const r = rank(fx.user, [{ id: "a", name: "No coords", tier: 1, lat: null, lng: null }]);
    expect(r.zone).toBe("gap");
    expect(r.nearestAny).toBeNull();
  });
  it("T1/T2 beyond budget but inside range -> stabilise (SPEC rule 2 as written)", () => {
    const r = rank(fx.user, [{ id: "a", name: "T1 40min", tier: 1, lat: 13.17, lng: 80 }]);
    expect(r.zone).toBe("stabilise");
  });
  it("options: primary first, up to 3, each with a golden-hour window key", () => {
    const hs = [
      { id: "a", name: "A", tier: 1, lat: 13.05, lng: 80 }, { id: "b", name: "B", tier: 3, lat: 13.1, lng: 80 },
      { id: "c", name: "C", tier: 3, lat: 13.15, lng: 80 }, { id: "d", name: "D", tier: 2, lat: 13.2, lng: 80 } ];
    const r = rank(fx.user, hs);
    expect(r.options.map((o) => o.id)).toEqual(["a", "b", "c"]); // primary is already T1, so fill with nearest
    expect(r.options.map((o) => o.window)).toEqual(["budget", "budget", "range"]);
  });
  it("stabilisation primary still shows the nearest trauma centre in the list", () => {
    const hs = [{ id: "s", name: "S", tier: 3, lat: 13.03, lng: 80 }, { id: "s2", name: "S2", tier: 3, lat: 13.04, lng: 80 },
      { id: "s3", name: "S3", tier: 3, lat: 13.05, lng: 80 }, { id: "t", name: "T", tier: 1, lat: 13.17, lng: 80 }];
    const r = rank(fx.user, hs);
    expect(r.zone).toBe("stabilise");
    expect(r.options.map((o) => o.id)).toEqual(["s", "t", "s2"]);
  });
  it("estimate formula: 20 km -> 42 min", () => {
    expect(estimateMinutes(20)).toBeCloseTo(42);
    expect(haversineKm({ lat: 13, lng: 80 }, { lat: 14, lng: 80 })).toBeCloseTo(111.2, 0);
  });
});
