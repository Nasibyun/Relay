import test from "node:test";
import assert from "node:assert/strict";
import { Timeline, maxFrames } from "../src/timeline.ts";
import { Simulation, loads, original } from "../src/engine.ts";
import { compare } from "../src/experiment.ts";
import {
  camera,
  project,
  projectedTrack,
  onMap,
  flatCamera,
} from "../src/camera.ts";
import orbit from "../src/orbit.json" with { type: "json" };
test("return to latest restores exact post-fault state including history and latency samples", () => {
  const t = new Timeline(orbit);
  t.command({ type: "load", value: 2 });
  t.advance(700);
  t.command({ type: "cut" });
  t.advance(342);
  const tip = structuredClone(t.sim.snapshot());
  t.command({ type: "seek", time: 1151 });
  assert.equal(t.sim.time, 1150);
  assert.equal(t.sim.down.size, 0);
  assert.equal(t.snapshot().rewound, true);
  t.command({ type: "latest" });
  assert.deepEqual(t.sim.snapshot(), { ...tip, paused: true });
  assert.equal(t.snapshot().rewound, false);
});
test("forked queues, packets and admissions evolve in isolation", () => {
  const s = new Simulation(orbit);
  s.load = 2;
  s.advance(703);
  const copy = s.fork();
  const expected = structuredClone(copy.snapshot());
  s.command({ type: "cut" });
  s.advance(100);
  assert.deepEqual(copy.snapshot(), expected);
  const baseline = new Simulation(orbit);
  baseline.load = 2;
  baseline.advance(903);
  copy.advance(200);
  assert.deepEqual(copy.snapshot(), baseline.snapshot());
});
test("branch after rewind replaces the old future and matches a fresh run", () => {
  const t = new Timeline(orbit);
  t.advance(50);
  t.command({ type: "cut" });
  t.advance(990);
  t.command({ type: "seek", time: 1000 });
  t.command({ type: "policy", adaptive: true });
  assert.equal(t.snapshot().latest, 1000);
  assert.equal(t.sim.paused, true);
  t.command({ type: "load", value: 2 });
  t.command({ type: "pause" });
  t.advance(1230);
  const base = new Simulation(orbit);
  base.advance(1000);
  base.adaptive = true;
  base.load = 2;
  base.advance(1230);
  const { events, ...result } = t.sim.snapshot(),
    { events: omitted, ...ref } = base.snapshot();
  assert.deepEqual(result, ref);
  assert.equal(t.sim.down.size, 0);
});
test("long runs evict checkpoints, reset restores the graph and initial time", () => {
  const t = new Timeline(original);
  t.advance(18000);
  assert.equal(t.snapshot().earliest, 19000 - 50 * (maxFrames - 1));
  t.command({ type: "seek", time: 0 });
  assert.equal(t.sim.time, 7000);
  t.command({ type: "reset" });
  assert.deepEqual(t.snapshot(), new Timeline(original).snapshot());
});
test("adaptive preview is read-only and reports actual propagation after a cut", () => {
  const s = new Simulation(orbit);
  s.load = 2;
  s.adaptive = true;
  s.advance(500);
  const before = structuredClone(s.snapshot());
  for (let i = 0; i < 20; i++) s.preview();
  assert.deepEqual(s.snapshot(), before);
  const old = s.preview();
  s.command({ type: "cut" });
  assert.notDeepEqual(old.path, s.preview().path);
  const path = s.preview().path;
  assert.equal(path.at(-1), s.to);
  assert.equal(new Set(path).size, path.length);
  assert.equal(
    s.rejected.reduce((a, b) => a + b),
    s.overflow,
  );
});
test("paired experiments conserve all loads and report exact percentile bins", () => {
  for (const [index, load] of loads.entries()) {
    const { rows } = compare(0, 1, orbit, index);
    for (const r of rows) {
      assert.equal(r.sent, load * 10);
      assert.equal(r.delivered + r.dropped, r.sent);
      assert.equal(
        r.distribution.reduce((sum, n) => sum + n, 0),
        r.delivered,
      );
      for (const p of [50, 95, 99]) {
        const target = Math.ceil((p * r.delivered) / 100);
        const rank = r.distribution
          .slice(0, r["p" + p])
          .reduce((a, b) => a + b, 0);
        assert.ok(rank < target && rank + r.distribution[r["p" + p]] >= target);
      }
    }
    if (load === 420)
      assert.deepEqual(
        rows.map((r) => [r.dropped, r.p95]),
        [
          [950, 157],
          [0, 67],
        ],
      );
  }
});
test("camera and arcs maintain endpoint positions across narrow and wide displays", () => {
  for (const [width, height] of [
    [340, 410],
    [930, 580],
    [1400, 730],
  ]) {
    const c = camera(orbit, { width, height }, 1, 0, 0);
    const [a, b] = orbit.cities.map((p) => project(c, p));
    for (const q of [a, b])
      assert.ok(q.x > 0 && q.x < width && q.y > 0 && q.y < height && q.z > 0);
    assert.deepEqual(projectedTrack([a, b], Infinity).at(0), [a.x, a.y]);
    assert.deepEqual(projectedTrack([a, b], Infinity).at(1), [b.x, b.y]);
    const flat = flatCamera(orbit, { width, height }, 1, 0, 0);
    for (const city of orbit.cities) {
      const p = onMap(flat, city);
      assert.ok(p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height);
    }
  }
});
