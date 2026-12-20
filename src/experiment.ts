import { Simulation, loads, original } from "./engine.ts";
export const duration = 10;
export const stress = loads.length - 1;
export function compare(
  from: number,
  to: number,
  graph: import("./engine.ts").Graph = original,
  load = stress,
) {
  const rows = [false, true].map((adaptive) => {
    const s = new Simulation(graph);
    s.from = from;
    s.to = to;
    s.adaptive = adaptive;
    s.load = load;
    const delays: number[] = [];
    s.onDelivery = (delay) => delays.push(delay);
    s.advance(duration * 1000);
    // No new traffic. Include every surviving packet, even the last injection.
    while (s.packets.length) s.advance(1, false);
    delays.sort((a, b) => a - b);
    return {
      policy: adaptive ? "Queue-aware" : "Shortest",
      sent: s.sent,
      delivered: s.delivered,
      dropped: s.lost,
      p50: delays[Math.ceil(delays.length * 0.5) - 1] ?? 0,
      p99: delays[Math.ceil(delays.length * 0.99) - 1] ?? 0,
      distribution: delays.reduce((counts: number[], delay) => {
        counts[delay] = (counts[delay] ?? 0) + 1;
        return counts;
      }, []),
      p95: delays[Math.ceil(delays.length * 0.95) - 1] ?? 0,
    };
  });
  return { from, to, rows, load };
}
export type Comparison = ReturnType<typeof compare>;
