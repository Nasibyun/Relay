import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulation, route, links, cities, edge } from "../src/engine.ts";
const fresh = () => {
  const s = new Simulation();
  s.advance(1000);
  return s;
};
test("Dijkstra matches Floyd-Warshall for all pairs with each possible single cut and no cut", () => {
  const n = cities.length;
  for (let x = -1; x < links.length; x++) {
    const d = cities.map((_, i) =>
      cities.map((_, j) => (i === j ? 0 : Infinity)),
    );
    links.forEach(([a, b, w], i) => {
      if (i !== x) d[a][b] = d[b][a] = w;
    });
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const { cost, path } = route(i, j, new Set([x]));
        assert.equal(cost, d[i][j]);
        assert.equal(path[0], i);
        assert.equal(path.at(-1), j);
        assert.equal(new Set(path).size, path.length);
        assert.equal(
          path.slice(1).reduce((v, u, k) => {
            const id = edge(path[k], u);
            assert.notEqual(id, x);
            return v + links[id][2];
          }, 0),
          cost,
        );
      }
  }
});
test("stable ties and disconnected vertices", () => {
  const g = [
    [0, 2, 1],
    [0, 1, 1],
    [2, 3, 1],
    [1, 3, 1],
  ];
  assert.deepEqual(route(0, 3, new Set(), g, 4).path, [0, 1, 3]);
  assert.deepEqual(route(0, 3, new Set([0, 1]), g, 4), {
    path: [],
    cost: Infinity,
  });
});
test("exact transmission, propagation and first delivery", () => {
  const s = new Simulation();
  s.advance(68);
  assert.equal(s.delivered, 0);
  s.advance(1);
  // Packet 5 starts at t=28 and reaches Kansas City before packet 1 reaches NYC.
  assert.deepEqual(s.metrics().slice(0, 4), [1, 41, 0, 0]);
  assert.equal(s.packets.find((p) => p.born === 6).arrival, 73);
  s.advance(4);
  assert.deepEqual(s.metrics().slice(0, 4), [2, 67, 0, 0]);
});
test("cut flushes both directions and invalidates cached paths", () => {
  const s = fresh(),
    id = edge(5, 9),
    count = s.packets.filter((p) => p.link === id).length;
  assert.ok(count > 0);
  s.command({ type: "cut" });
  assert.equal(s.severed, count);
  assert.equal(s.find().cost, 58);
  s.command({ type: "heal" });
  assert.equal(s.find().cost, 55);
});
test("full partition drains rolling samples and restoration recovers", () => {
  const s = fresh();
  links.forEach((_, i) => s.toggle(i));
  s.advance(1100);
  assert.equal(s.metrics()[0], 0);
  assert.equal(s.metrics()[1], 0);
  assert.ok(s.unreachable > 0);
  s.command({ type: "heal" });
  s.advance(1500);
  assert.ok(s.metrics()[0] > 0);
});
test("overload respects eight waiting slots and per-direction service time", () => {
  const s = fresh();
  s.command({ type: "load", value: 2 });
  for (let i = 0; i < 1800; i++) {
    s.advance(1);
    const q = new Map();
    for (const p of s.packets) {
      const k = p.link + "-" + p.u,
        prev = q.get(k) ?? [];
      assert.ok(p.depart - s.time <= 32);
      assert.ok(prev.every((t) => Math.abs(p.depart - t) >= 4));
      prev.push(p.depart);
      q.set(k, prev);
      assert.ok(prev.filter((t) => t > s.time).length <= 8);
    }
  }
  assert.ok(s.overflow > 0);
  assert.ok(s.metrics()[1] > 67);
});
test("chaos sequence conserves every packet and bounds logs", () => {
  const s = fresh();
  for (let i = 0; i < 400; i++) {
    s.toggle((i * 17) % links.length);
    s.advance(23);
    assert.equal(s.sent, s.delivered + s.lost + s.packets.length);
    assert.equal(s.lost, s.severed + s.overflow + s.unreachable);
    assert.ok(s.packets.every((p) => !s.down.has(p.link)));
  }
  assert.equal(s.history.length, 60);
  assert.equal(s.events.length, 40);
});
test("batching does not affect replay and reset clears state", () => {
  const a = fresh(),
    b = fresh();
  for (const s of [a, b]) {
    s.command({ type: "cut" });
    s.command({ type: "load", value: 2 });
  }
  a.advance(500);
  for (let i = 0; i < 100; i++) b.advance(5);
  assert.deepEqual(a.snapshot(), b.snapshot());
  a.command({ type: "reset" });
  assert.deepEqual(a.snapshot(), fresh().snapshot());
});
test("swapping endpoints and single stepping", () => {
  const s = fresh();
  s.command({ type: "from", value: 13 });
  s.command({ type: "step" });
  assert.deepEqual([s.from, s.to, s.time, s.paused], [13, 1, 1010, true]);
});
import { compare } from "../src/experiment.ts";
test("paired experiment drains exactly 4,200 injections per policy and reproduces its baseline", () => {
  const trial = compare(1, 13);
  assert.deepEqual(trial, compare(1, 13));
  for (const row of trial.rows) {
    assert.equal(row.sent, 4200);
    assert.equal(row.sent, row.delivered + row.dropped);
  }
  const [base, adaptive] = trial.rows;
  assert.deepEqual(
    [base.dropped, base.p95, adaptive.dropped, adaptive.p95],
    [982, 131, 0, 83],
  );
});
test("queue-aware forwarding strictly reduces remaining distance under stress", () => {
  const s = new Simulation();
  s.adaptive = true;
  s.load = 2;
  for (let t = 0; t < 2500; t++) {
    s.advance(1);
    for (const p of s.packets)
      assert.ok(s.find(p.v, p.dest).cost < s.find(p.u, p.dest).cost);
  }
  assert.equal(s.unreachable, 0);
});
test("a restored link accepts fresh traffic without reviving old reservations", () => {
  const s = fresh();
  s.load = 2;
  s.advance(500);
  const id = edge(1, 5);
  assert.ok(s.packets.some((p) => p.link === id && p.depart > s.time));
  s.toggle(id);
  s.toggle(id);
  const start = s.time;
  while (s.time < start + 20 && !s.packets.some((p) => p.link === id))
    s.advance(1);
  assert.equal(s.packets.find((p) => p.link === id).depart, s.time);
});
test("direct link ties on losses and percentiles while some background delays differ", () => {
  const [a, b] = compare(1, 2).rows;
  assert.ok(a.dropped > 0);
  for (const r of [a, b]) {
    assert.deepEqual(
      [r.sent, r.delivered, r.dropped, r.p50, r.p95, r.p99],
      [4200, 3347, 853, 44, 53, 63],
    );
  }
  assert.notDeepEqual(a.distribution, b.distribution);
  assert.equal(
    a.distribution.reduce((sum, n) => sum + n, 0),
    3347,
  );
  assert.equal(
    b.distribution.reduce((sum, n) => sum + n, 0),
    3347,
  );
});
