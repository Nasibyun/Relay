# Relay • Interview preparation

## 60-second pitch

“I built Relay to answer a networking question. If every router picks the path with the lowest propagation delay, what happens when everyone picks the same path? I wrote a deterministic TypeScript simulator that builds networks of up to 15 routers from a worldwide offline city index. Each transmitter has its own FIFO queue, so I can show exactly when a packet waits, arrives, or gets dropped. A Web Worker owns the clock and React animates snapshots. When I cut the Dhaka–Chongqing link, the route changes immediately. I can rewind to just before the cut and change the routing policy from the same queue state.

I also built a comparison that runs identical traffic through two policies. One uses Dijkstra. The other considers local queue delay while requiring progress toward the destination. In my Panipat–Tokyo stress test, drops fell from 950 to zero and P95 latency fell from 157 to 67 milliseconds over 4,200 simulated packets. I can also show a route where both policies tie. That counterexample is why I report results per scenario.”

## How to explain the world view

Start on Panipat → Tokyo. The two endpoints and surrounding hubs form a small geographic graph. The city catalog provides names and coordinates. GeographicLib computes shortest surface distances on the WGS84 ellipsoid, including across the date line. The route inspector sums each hop separately so a detour changes the routed distance while direct distance stays fixed. A synthetic cost model converts that distance to a positive integer link weight. Kruskal builds a connected network, then the generator adds a second crossing wherever a tree edge is a bridge. Dijkstra finds routes on this network. Removing one link can change a path but cannot disconnect the initial generated graph. Multiple cuts can still isolate a router.

Reproduce the opening comparison with `npm run benchmark -- Panipat Tokyo`. The **Panipat → Bengaluru** preset offers a second example within India. Under stress, shortest dropped 853 packets with 54 ms P95. Queue-aware dropped zero with 31 ms P95. Click **Presets → US classic · SFO → NYC** before demonstrating the US examples. Map labels on generated graphs are local IDs. The benchmark CLI treats two recognized classic codes as the original graph.

## Eight questions worth practicing

### 1. In US classic SFO → NYC, why does the inspector say 55 ms while the first foreground packet takes 67 ms?

The weight on each edge is propagation. SFO → DEN → ORD → NYC costs 19 + 20 + 16 = 55 ms. Each hop adds four milliseconds to transmit, giving 67 ms with empty queues. The first foreground packet is born at 6 ms and arrives at 73 ms. The fifth injection is background traffic and arrives at 69 ms. The exact-timing test checks both. Global delivery order can differ from injection order even with FIFO service at each transmitter.

### 2. Why use Dijkstra, and how did you verify the implementation?

The network is weighted with positive costs. BFS would minimize hop count. In src/engine.ts, route scans vertices to pick the closest unsettled one. Positive weights ensure a later path through another unsettled vertex cannot improve that distance. Strict relaxation and fixed index order break ties deterministically. The O(V² + E) scan is straightforward for 15 vertices. The first test computes Floyd–Warshall independently and checks both the distance and reconstructed path for every pair on 30 graph variants. It also rejects routes containing cycles or the disabled link.

### 3. Where is the queue if there is no queue object?

Simulation.forward stores the next available service time separately for each direction. If the clock reads 100 and a transmitter is reserved through 112, the new packet waits 12 ms. It starts at 112, finishes transmitting at 116 and arrives at 116 plus propagation. Each accepted packet reserves exactly four milliseconds. A start at 132 is allowed and a start at 133 is rejected. Active packet records retain the reservations. This works for ordered, fixed-size service. With variable packet sizes, time alone cannot enforce a packet-count limit. I would use a deque and track both bytes and length.

### 4. What happens if I cut a link while a packet is traveling?

Simulation.toggle removes every active record assigned to that link, resets both transmitter clocks and clears the route cache. It counts each affected packet exactly once. A packet on another link finishes that hop and consults the new graph on arrival. A fully isolated destination yields an empty path. Restoration affects future decisions and does not recreate lost packets. The chaos test verifies packet conservation and that the loss categories sum to the total across 400 toggles. Instant knowledge of failures is a simplifying assumption.

### 5. Can queue-aware routing loop or make performance worse?

Simulation.nextHop only considers a neighbor with strictly smaller shortest propagation distance to the destination. A cycle on a fixed graph would require that distance to decrease and return to its initial value, which is impossible. Across topology changes the distance function can change, so each packet also carries a finite hop budget. The policy only sees local wait and estimates the rest from shortest paths. It can steer traffic toward a downstream bottleneck or overlook a useful detour. Run `npm run benchmark -- SFO LAX` to show that only the direct link makes progress. Both policies lose 853 packets.

### 6. How do you know the comparison is fair?

In src/experiment.ts, both engines receive the same endpoints, empty starting queues, intact links, fixed 10-second injection period and identical deterministic background schedule. At 420 packets/s, the foreground offers 336 packets/s against 250 packets/s per direction. The remaining 84 packets/s rotate across background routes. Each engine drains before reporting. This avoids misclassifying slow packets as lost at the end. P95 excludes dropped packets, so always present delivery counts alongside latency. Repetition here tests reproducibility. It gives no statistical confidence about real Internet traffic.

### 7. How do you rewind safely while the animation runs?

src/worker.ts has one writer. Its event loop handles a command or a batch of ticks to completion. The main thread gets structured clones. SVG interpolation cannot mutate route or queue state. The same commands issued at the same simulated times produce the same outcomes. The worker maintains a bounded timeline in src/timeline.ts. Simulation.fork() shares immutable graph and result records, copies packet objects and reservation arrays, and clones cache and outage containers. A seek restores a copy and pauses. Changing a policy while rewound truncates later frames. A shallow copy of the packets would corrupt earlier snapshots on the next hop. The isolation and branch tests in tests/orbit.test.mjs compare restored state to independent runs. A real-time click can land on a different tick, so replay across sessions would need command timestamps. The paired benchmark temporarily occupies the worker. A separate experiment worker would isolate longer runs.

### 8. What breaks at 100,000 routers?

Cold O(V²) searches, cached full paths, scanning links per hop and scanning active packets every millisecond all become expensive. I would index each outgoing edge with its direction, run heap-based Dijkstra on the reversed graph for hot destinations, and retain one next hop per router per hot destination. Use a priority queue keyed by arrival time and a sequence number for stable ties. A link generation counter can invalidate events scheduled before a cut. For the frontend, send aggregated link occupancy and sample a bounded number of animated packets. Profile routing, event processing and snapshot transfer separately before optimizing.

## What to say honestly

- Relay simulates traffic. It does not transmit packets across cities, implement TCP or exchange OSPF updates.
- The traffic generator is synthetic and periodic. The claim of zero loss applies only to the specified paired example.
- The live screen previews either routing policy using current queues. A packet can see different waits by the time it reaches a later hop. The comparison starts fresh with all links available, regardless of current cuts.
- Playback speed depends on browser scheduling. Packet timing depends on simulated ticks. There is no measured frame-rate guarantee.
- Use the first-person pitch and résumé bullets once you have reviewed the code and can reproduce and explain the results. Describe development assistance accurately if asked.

## Next version

1. Record command tapes with a topology hash, simulated timestamp and sequence number. Replay them in CI against both policies.
2. Model routing convergence with per-router topology versions, delayed failure notices and explicit loop traces.
3. Add variable packet sizes and per-link rates. Evaluate fairness per flow and report head-of-line blocking.
4. Benchmark an event heap against the tick engine using the same traces. Require exact packet-accounting parity before switching.
