import cities from "./cities.json" with { type: "json" };
export { cities };
export const links = [
  [0, 1, 18],
  [0, 3, 16],
  [0, 7, 28],
  [1, 2, 9],
  [1, 3, 13],
  [1, 5, 19],
  [2, 4, 8],
  [3, 5, 9],
  [3, 4, 12],
  [4, 5, 13],
  [4, 6, 16],
  [5, 7, 15],
  [5, 8, 14],
  [5, 9, 20],
  [5, 6, 14],
  [6, 8, 9],
  [6, 10, 15],
  [7, 9, 8],
  [8, 9, 9],
  [8, 10, 13],
  [9, 10, 12],
  [9, 12, 12],
  [9, 13, 16],
  [10, 11, 11],
  [10, 12, 10],
  [11, 12, 19],
  [12, 13, 6],
  [13, 14, 5],
  [9, 14, 21],
];
export function route(
  start: number,
  end: number,
  down: Set<number>,
  edges = links,
  n = cities.length,
) {
  const dist = Array<number>(n).fill(Infinity),
    prev = Array<number>(n).fill(-1),
    seen = new Set<number>();
  const adj: number[][][] = Array.from({ length: n }, () => []);
  edges.forEach(([a, b, w], i) => {
    if (!down.has(i)) {
      adj[a].push([b, w]);
      adj[b].push([a, w]);
    }
  });
  dist[start] = 0;
  while (true) {
    let u = -1;
    for (let i = 0; i < n; i++)
      if (!seen.has(i) && dist[i] < (u < 0 ? Infinity : dist[u])) u = i;
    if (u < 0 || u === end) break;
    seen.add(u);
    for (const [v, w] of adj[u])
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
  }
  const path: number[] = [];
  if (isFinite(dist[end]))
    for (let i = end; i !== -1; i = prev[i]) path.push(i);
  return { path: path.reverse(), cost: dist[end] };
}
export function edge(a: number, b: number, edges = links) {
  return edges.findIndex(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}
export type Packet = {
  born: number;
  dest: number;
  u: number;
  v: number;
  link: number;
  depart: number;
  arrival: number;
  focus: boolean;
  ttl: number;
};
export type Command =
  | { type: "policy"; adaptive: boolean }
  | { type: "cut" | "heal" | "reset" | "pause" | "step" }
  | { type: "link" | "speed" | "load" | "from" | "to"; value: number };
export const serviceMs = 4;
export const queueSlots = 8;
export const loads = [80, 180, 420];
export const label = (i: number) => cities[i].id;
export const pair = (i: number) => links[i].slice(0, 2).map(label).join(" ↔ ");
export type Graph = {
  cities: { id: string }[];
  links: number[][];
  from: number;
  to: number;
};
export const original = { cities, links, from: 1, to: 13 };
export class Simulation {
  graph: Graph;
  // Cumulative admissions and tail drops for each physical link.
  admitted: number[];
  rejected: number[];
  fork() {
    // The graph, emitted events and delivered samples never mutate. Reservations
    // and in-flight packets do, so isolate them before playback continues.
    const copy = Object.assign(new Simulation(this.graph), this);
    copy.admitted = this.admitted.slice();
    copy.rejected = this.rejected.slice();
    copy.ready = this.ready.map((row) => row.slice());
    copy.packets = this.packets.map((p) => ({ ...p }));
    copy.history = this.history.slice();
    copy.results = this.results.slice();
    copy.events = this.events.slice();
    copy.cache = new Map(this.cache);
    copy.down = new Set(this.down);
    return copy;
  }
  label(i: number) {
    return this.graph.cities[i].id;
  }
  pair(i: number) {
    return this.graph.links[i]
      .slice(0, 2)
      .map((n) => this.label(n))
      .join(" ↔ ");
  }

  time = 0;
  from = 1;
  to = 13;
  down = new Set<number>();
  load = 1;
  speed = 1;
  paused = false;
  sent = 0;
  delivered = 0;
  lost = 0;
  overflow = 0;
  severed = 0;
  unreachable = 0;
  packets: Packet[] = [];
  events: { time: number; message: string; kind: string }[] = [];
  history: number[][] = [];
  private credit = 0;
  private ready: number[][];
  private cache = new Map<number, ReturnType<typeof route>>();
  private results: { time: number; delay: number }[] = [];
  adaptive = false;
  // Optional sink for finite experiments. Live runs only keep a rolling window.
  onDelivery: ((delay: number) => void) | undefined = undefined;
  constructor(graph: Graph = original) {
    this.graph = graph;
    this.admitted = graph.links.map(() => 0);
    this.rejected = graph.links.map(() => 0);
    this.from = graph.from;
    this.to = graph.to;
    this.ready = graph.links.map(() => [0, 0]);
    this.log(
      "Topology online · " + this.graph.links.length + " bidirectional links",
    );
    this.announce();
  }
  log(message: string, kind = "info") {
    this.events.unshift({ time: this.time, message, kind });
    this.events.length = Math.min(40, this.events.length);
  }
  find(a = this.from, b = this.to) {
    const k = a * this.graph.cities.length + b;
    if (!this.cache.has(k))
      this.cache.set(
        k,
        route(a, b, this.down, this.graph.links, this.graph.cities.length),
      );
    return this.cache.get(k)!;
  }
  announce() {
    const { path, cost } = this.preview();
    this.log(
      path.length
        ? path.map((n) => this.label(n)).join(" → ") + " · " + cost + " ms"
        : "No route · destination isolated",
      path.length ? "ok" : "bad",
    );
  }
  toggle(i: number) {
    const failed = !this.down.delete(i);
    if (failed) {
      this.down.add(i);
      const before = this.packets.length;
      this.packets = this.packets.filter((p) => p.link !== i);
      const count = before - this.packets.length;
      this.lost += count;
      this.severed += count;
      this.ready[i] = [0, 0];
      this.log(
        this.pair(i) +
          " down · " +
          count +
          (count === 1 ? " packet discarded" : " packets discarded"),
        "bad",
      );
    } else this.log(this.pair(i) + " restored", "ok");
    this.cache.clear();
    this.announce();
  }
  command(c: Command) {
    switch (c.type) {
      case "policy":
        this.adaptive = c.adaptive;
        this.log(
          c.adaptive
            ? "Queue-aware forwarding enabled"
            : "Shortest-path forwarding enabled",
        );
        this.announce();
        break;
      case "pause":
        this.paused = !this.paused;
        break;
      case "speed":
        this.speed = c.value;
        break;
      case "step":
        this.paused = true;
        this.advance(10);
        break;
      case "link":
        this.toggle(c.value);
        break;
      case "cut": {
        const path = this.preview().path;
        if (path.length > 1) {
          const mid = Math.floor(path.length / 2);
          this.toggle(edge(path[mid - 1], path[mid], this.graph.links));
        }
        break;
      }
      case "heal":
        this.down.clear();
        this.cache.clear();
        this.log("All links restored", "ok");
        this.announce();
        break;
      case "load":
        this.load = c.value;
        this.log("Offered load changed to " + loads[this.load] + " pkt/s");
        break;
      case "from":
      case "to": {
        const other = c.type === "from" ? "to" : "from";
        if (c.value === this[other]) this[other] = this[c.type];
        this[c.type] = c.value;
        for (const p of this.packets) p.focus = false;
        this.announce();
        break;
      }
      case "reset":
        Object.assign(this, new Simulation(this.graph));
        this.advance(1000);
    }
  }
  // Enforce strict progress in base distance even when the departure queue changes.
  nextHop(u: number, dest: number) {
    const base = this.find(u, dest);
    if (!this.adaptive || !base.path.length) return base.path[1];
    let best = Infinity,
      next = base.path[1];
    for (let i = 0; i < this.graph.links.length; i++) {
      const [a, b, w] = this.graph.links[i];
      if ((a !== u && b !== u) || this.down.has(i)) continue;
      const v = u === a ? b : a;
      const rest = this.find(v, dest);
      if (rest.cost >= base.cost) continue;
      const wait = Math.max(0, this.ready[i][Number(a !== u)] - this.time);
      if (wait > queueSlots * serviceMs) continue;
      const estimate = wait + w + rest.cost + serviceMs * rest.path.length;
      if (estimate < best) {
        best = estimate;
        next = v;
      }
    }
    // If all progress links are full, normal admission on the shortest link drops it.
    return next;
  }
  // Snapshot of the next routing choices under current queues. No reservations.
  preview() {
    const base = this.find();
    if (!this.adaptive || !base.path.length) return base;
    const path = [this.from];
    let cost = 0;
    while (path[path.length - 1] !== this.to) {
      const u = path[path.length - 1],
        v = this.nextHop(u, this.to);
      cost += this.graph.links[edge(u, v, this.graph.links)][2];
      path.push(v);
    }
    return { path, cost };
  }
  private forward(p: Packet) {
    if (p.u === p.dest) {
      this.delivered++;
      this.onDelivery?.(this.time - p.born);
      this.results.push({ time: this.time, delay: this.time - p.born });
      return;
    }
    const next = this.nextHop(p.u, p.dest);
    if (next === undefined || !p.ttl--) {
      this.lost++;
      this.unreachable++;
      return;
    }
    const i = edge(p.u, next, this.graph.links),
      [a, , delay] = this.graph.links[i],
      dir = Number(a !== p.u);
    const depart = Math.max(this.time, this.ready[i][dir]);
    // A directional transmitter serves one packet per 4 ms, with eight waiting slots.
    if (depart - this.time > queueSlots * serviceMs) {
      this.lost++;
      this.overflow++;
      this.rejected[i]++;
      if (this.overflow === 1)
        this.log("Queue full on " + this.pair(i) + " · tail drop", "bad");
      return;
    }
    this.admitted[i]++;
    this.ready[i][dir] = depart + serviceMs;
    Object.assign(p, {
      v: next,
      link: i,
      depart,
      arrival: depart + serviceMs + delay,
    });
    this.packets.push(p);
  }
  advance(ms: number, inject = true) {
    for (let t = 0; t < ms; t++) {
      this.time++;
      const active = this.packets;
      this.packets = [];
      for (const p of active) {
        if (p.arrival === this.time) {
          p.u = p.v;
          this.forward(p);
        } else this.packets.push(p);
      }
      if (inject) this.credit += loads[this.load];
      if (this.credit >= 1000) {
        this.credit -= 1000;
        const k = ++this.sent,
          focus = k % 5 !== 0;
        const u = focus ? this.from : (k / 5) % this.graph.cities.length;
        const dest = focus
          ? this.to
          : (u + Math.min(7, this.graph.cities.length - 1)) %
            this.graph.cities.length;
        this.forward({
          born: this.time,
          u,
          dest,
          focus,
          ttl: this.graph.cities.length,
          v: -1,
          link: -1,
          depart: 0,
          arrival: 0,
        });
      }
      while (this.results.length && this.results[0].time <= this.time - 1000)
        this.results.shift();
      if (this.time % 50 === 0) {
        this.history.push(this.metrics());
        if (this.history.length > 60) this.history.shift();
      }
    }
  }
  metrics() {
    const delays = this.results.map((r) => r.delay).sort((a, b) => a - b);
    return [
      delays.length,
      delays[Math.ceil(delays.length * 0.95) - 1] ?? 0,
      this.sent ? (100 * this.lost) / this.sent : 0,
      this.packets.filter((p) => p.depart > this.time).length,
      this.packets.length,
    ];
  }
  snapshot() {
    const {
      time,
      from,
      to,
      load,
      speed,
      paused,
      sent,
      delivered,
      lost,
      overflow,
      severed,
      unreachable,
      packets,
      events,
      history,
    } = this;
    return {
      time,
      from,
      to,
      load,
      speed,
      paused,
      sent,
      delivered,
      lost,
      overflow,
      severed,
      unreachable,
      packets,
      events,
      history,
      down: [...this.down],
      admitted: this.admitted,
      rejected: this.rejected,
      adaptive: this.adaptive,
      route: this.preview(),
      metrics: this.metrics(),
    };
  }
}
export type Frame = ReturnType<Simulation["snapshot"]>;
