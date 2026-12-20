import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  makeSearch,
  distance,
  coordinates,
  india,
  presets,
  place,
} from "../src/geography.ts";
import { buildNetwork } from "../src/buildNetwork.ts";
import { Simulation, route } from "../src/engine.ts";
import { compare } from "../src/experiment.ts";
import initial from "../src/india.json" with { type: "json" };
const { places, countries } = JSON.parse(
  gunzipSync(Buffer.from(readFileSync("src/places.txt", "utf8"), "base64")),
);
const find = makeSearch(places, countries);
const build = (a, b) => buildNetwork(a, b, places, countries);
test("city lookup ranks names, normalizes accents and recognizes Indian aliases", () => {
  for (const [query, expected] of [
    ["Delhi", "Delhi"],
    ["new york", "New York City"],
    ["Bangalore", "Bengaluru"],
    ["panipat", "Panipat"],
    ["kurukshetra", "Kurukshetra (Thanesar)"],
    ["Gurgaon", "Gurugram"],
    ["sao paulo", "São Paulo"],
    ["Paris France", "Paris"],
  ])
    assert.equal(find(query)[0].name, expected);
  assert.equal(find("toronto")[0].country, "Canada");
  assert.equal(find("New Delhi")[0].country, "India");
  assert.equal(find("notarealtownxyz").length, 0);
});
test("coordinates are bounded and antimeridian distance wraps", () => {
  assert.equal(coordinates("90, -180").lat, 90);
  for (const q of ["91,55", "0,181", "1,NaN", "-91,-45"])
    assert.equal(coordinates(q), undefined);
  assert.ok(
    Math.abs(
      distance(coordinates("0,179"), coordinates("0,-179")) - 222.63898,
    ) < 0.01,
  );
  assert.throws(() => build(india[0], india[0]));
  assert.throws(() => build(coordinates("0,180"), coordinates("0,-180")));
});
test("precomputed Indian view matches a fresh build", () => {
  const graph = build(...india);
  assert.deepEqual(graph.cities, initial.cities);
  assert.deepEqual(graph.links, initial.links);
});
for (const [a, b] of [
  ...presets.map((p) => p.pair),
  [india[0], find("kurukshetra")[0]],
  [coordinates("0,179"), coordinates("0,-179")],
  [coordinates("-90,0"), coordinates("90,0")],
  [coordinates("12.00001,25"), coordinates("12,25")],
  [find("Sydney")[0], find("Toronto")[0]],
]) {
  test(
    "connected after every single link cut · " +
      a.name +
      " → " +
      b.name +
      " " +
      a.lat,
    () => {
      const g = build(a, b);
      assert.ok(g.cities.length >= 3 && g.cities.length <= 15);
      assert.ok(
        g.cities.every((c) => Number.isFinite(c.lon) && Number.isFinite(c.lat)),
      );
      for (const c of g.cities) {
        assert.ok(
          c.xy[0] >= 0 && c.xy[0] <= 900 && c.xy[1] >= 0 && c.xy[1] <= 500,
        );
      }
      assert.equal(new Set(g.cities.map((c) => c.id)).size, g.cities.length);
      for (let i = 0; i < g.links.length; i++)
        for (let j = 1; j < g.cities.length; j++)
          assert.ok(
            Number.isFinite(
              route(0, j, new Set([i]), g.links, g.cities.length).cost,
            ),
          );
      const sim = new Simulation(g);
      sim.advance(1000);
      sim.command({ type: "cut" });
      sim.advance(1500);
      assert.ok(sim.delivered > 0);
      assert.equal(sim.sent, sim.lost + sim.delivered + sim.packets.length);
      sim.command({ type: "reset" });
      assert.deepEqual(sim.find(), new Simulation(g).find());
    },
  );
}
test("paired comparison uses the generated graph", () => {
  for (const r of compare(0, 1, initial).rows)
    assert.equal(r.delivered + r.dropped, 4200);
});
import { track } from "../src/geography.ts";
import { flatCamera, onMap, projectedTrack } from "../src/camera.ts";
test("WGS84 reference distances include poles, antipodes and Indian endpoints", () => {
  for (const [a, b, expected] of [
    [coordinates("0,0"), coordinates("0,1"), 111.319490793],
    [coordinates("90,0"), coordinates("-90,0"), 20003.931458625],
    [coordinates("0,0"), coordinates("0,180"), 20003.931458625],
    [coordinates("-41.32,174.81"), coordinates("40.96,-5.50"), 19959.679267354],
    [find("kurukshetra")[0], find("pondicherry")[0], 2021.280879114],
  ]) {
    assert.ok(Math.abs(distance(a, b) - expected) < 1e-6);
    assert.ok(Math.abs(distance(a, b) - distance(b, a)) < 1e-7);
    const samples = track(a, b);
    for (let i = 1; i < samples.length; i++)
      assert.ok(
        Math.abs(
          distance(samples[i - 1], samples[i]) -
            expected / (samples.length - 1),
        ) < 1e-6,
      );
  }
});
test("Kurukshetra to Puducherry zoom reveals neighboring regions, preserving the geographic center", () => {
  const net = build(...presets[3].pair);
  const size = { width: 905, height: 545 };
  const c = flatCamera(net, size, 1, 0, 0),
    z = flatCamera(net, size, 0.5, 0, 0);
  assert.equal(c.r, 2 * z.r);
  const city = coordinates("20,111");
  assert.ok(onMap(c, city).x > 905 && onMap(z, city).x < 905);
  for (const p of net.cities) {
    const a = onMap(c, p),
      b = onMap(z, p);
    assert.ok(a.x >= 0 && a.x <= 905 && a.y >= 0 && a.y <= 545);
    assert.ok(Math.abs((a.x - c.x) * 0.5 - (b.x - z.x)) < 1e-6);
    assert.ok(Math.abs((a.y - c.y) * 0.5 - (b.y - z.y)) < 1e-6);
  }
  const world = flatCamera(net, size, 0, 0, 1e5);
  assert.ok(world.r * 360 >= 905 - 1e-7 && world.sy * 180 >= 545 - 1e-7);
  assert.ok(Math.abs(world.lat) + world.y / world.sy <= 90 + 1e-7);
});
test("date line samples stay local while panning and split at the opposite meridian", () => {
  const a = coordinates("25,179"),
    b = coordinates("26,-179"),
    net = build(a, b);
  const cam = flatCamera(net, { width: 920, height: 510 }, 1, 0, 0);
  const local = track(a, b).map((pt) => onMap(cam, pt));
  const line = projectedTrack(local, cam.r * 360);
  assert.equal(line.d.match(/M/g).length, 1);
  assert.ok(line.at(0.5)[0] > 0 && line.at(0.5)[0] < 920);
  const far = projectedTrack(
    track(a, b).map((pt) => onMap({ ...cam, lon: 0 }, pt)),
    cam.r * 360,
  );
  assert.equal(far.d.match(/M/g).length, 2);
});
test("portable basemap and both imagery grids are complete", () => {
  const { world, labels } = JSON.parse(
    gunzipSync(readFileSync("src/world.bin")),
  );
  assert.ok(world.objects.countries.geometries.length > 150);
  assert.equal(labels.length, 24000);
  for (const [layer, n] of [
    ["day", 32],
    ["night", 72],
  ])
    for (let i = 0; i < n; i++) {
      const jpeg = readFileSync("src/tiles/" + layer + "-" + i + ".jpg");
      assert.equal(jpeg.readUInt16BE(0), 0xffd8);
      assert.equal(jpeg.readUInt16BE(jpeg.length - 2), 0xffd9);
    }
});
