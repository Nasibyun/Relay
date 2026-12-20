# Relay • Packet routing lab

**[🚀 Live Demo — relayconnects.vercel.app](https://relayconnects.vercel.app/)**

[GitHub Repository](https://github.com/Nasibyun/Relay)

**What happens when the shortest path is also the most congested?** Cut a link, overload a transmitter, or replay the same packet stream through two routing policies. Relay constructs a simulated network from two locations anywhere on Earth. It opens on a live Panipat → Tokyo simulation. Drag the globe, watch packets cross Asia, then rewind a failure and try a different decision.

The browser runs the entire simulation. No network probes, logins, API credentials, remote fonts or database. City positions provide geographic context. Link costs and traffic are synthetic inputs. Every counter comes from simulated events.

## Try it in a minute

| Time | Action | What to look for |
| --- | --- | --- |
| 0–10 s | Rotate the **Globe** and hit **Recenter**. | The opening path runs through Dhaka, Chongqing and Shanghai. Four 4 ms transmissions plus 45 ms propagation give 61 ms before waiting. |
| 10–20 s | Click **Cut link**. | The Dhaka–Chongqing link goes down. Traffic reroutes through Ürümqi, Ulan Bator and Harbin. Check the loss count and event log. |
| 20–30 s | Drag the playback slider left to before the cut. Click **Stress** and then **Resume**. | The cut disappears. The past becomes a new run with 336 foreground packets/s offered to a 250 packets/s transmitter. |
| 30–40 s | Click a route arc to inspect the two queues. Close the inspector and choose **Queue-aware** under **Routing policy**. | Watch the active route change as queues fill. **Analytics** shows link-level counters. |
| 40–50 s | Open **Experiments** and check **420 pkt/s**. Click **Export CSV**. | Compare 950 drops with zero across two fresh trials. Try **180 pkt/s** to see the difference disappear in the delivery rates. |
| 50–60 s | Click **Edit route**, then **Destination**. Search for Kurukshetra and select the Haryana result. | Relay switches to the regional map. Select **Presets → Panipat → Tokyo** to return. |

Use **F** for focus mode, **Space** to pause or resume when the page has focus and **Escape** to close an inspector or leave focus mode. **Step** advances 10 simulated ms. The sun or moon switches imagery. Layer controls hide links, packets or route labels. Use **Map** to see nodes beyond the globe's horizon. Routes under 2,500 km start on the flat map. Playback controls sit at the bottom of **Route setup**.

Try **Presets → Kurukshetra → Puducherry**. Zoom out three times to see the surrounding countries. The scale bar estimates east–west distance at the center. The route inspector shows 2,021.3 km direct, 2,026.2 km via Nagpur, and 2,551.9 km after **Cut link** with shortest-path routing. The preset uses the Thanesar coordinates for Kurukshetra.

### Choosing locations

Click **Source** or **Destination**. Search by city, add a country or region to disambiguate, click the world map and confirm **Use pin**, or enter signed decimal latitude and longitude separated by a comma, e.g. `28.6139, 77.2090`. Check the coordinates before selecting. Pins are approximate. Use coordinates for precision. Endpoints must be at least one metre apart. The world map uses a coarse outline. Local views do not show streets.

Search covers 172,220 GeoNames records across 246 country and territory codes, including 7,244 in India. Records may include towns, suburbs and alternate names. Kurukshetra uses the nearby Thanesar record. Bangalore matches Bengaluru. Offline support requires a modern browser with Web Workers, blob URLs and gzip DecompressionStream. The location worker initializes on first search. Locations stay in memory and the exported CSV includes endpoint coordinates.

Changing a city creates a fresh graph, clears faults and counters, and retains traffic, routing policy, speed and pause settings. The swap control reverses the flow on the current topology, keeping existing traffic. **Reset** reverts to the current network's initial direction, shortest-path routing, normal traffic and 1× after a one-second warm-up. Click any link or focus it and press Enter or Space to inspect both directions and cut or restore the link. Route presets also include both US classic experiments described below.

## Run in VS Code

Install Node.js 24 LTS with npm. Open the folder containing this README in VS Code. In its integrated terminal run

```sh
npm ci
npm test
npm run dev
```

Open the local URL printed by Vite. No environment file setup is required. After installation you can run locally without a cloud account.

| Command | Result |
| --- | --- |
| `npm run build` | Type-check and generate static assets in `dist/` |
| `npm run preview` | Serve the existing production build locally |
| `npm run offline` | Build and embed worker, fonts, notices and assets into `offline/Relay.html`. Open it in a modern browser with JavaScript and blob workers enabled. |
| `npm run benchmark -- SFO NYC` | Run the same comparison as the browser using Node |
| `npm run benchmark -- SFO LAX` | Reproduce the counterexample |
| `npm run benchmark -- Panipat Tokyo` | Reproduce the opening experiment |
| `npm run benchmark -- Panipat Bengaluru` | Reproduce the domestic example |
| `npm run benchmark -- "New Delhi" "London"` | Run the first city matches, printing exact coordinates |
| `npm run geodata` | Regenerate the bundled index, pin map and precomputed opening and domestic networks from pinned dependencies |

## Architecture

```mermaid
flowchart TD
    S[City search or pin] --> L[Location worker]
    L -->|Generated graph| A
    A[React controls] -->|Commands| B[Web Worker]
    B --> C[Live simulation]
    C <-->|Save or restore| T[Bounded timeline]
    B --> D[Paired experiment]
    D --> E[Shortest path run]
    D --> F[Queue-aware run]
    C --> G[Shared engine code]
    E --> G
    F --> G
    G --> H[Routing and link queues]
    H --> I[Packet outcomes]
    I -->|Live snapshots| J[Globe, map and telemetry]
    I -->|Trial results| K[Comparison and CSV]
```

- **src/engine.ts** owns graph search, virtual time, per-direction link reservations, loss accounting and rolling samples. It has no browser or React dependencies.
- **src/worker.ts** serializes commands and advances the simulation in integer ticks. It sends structured clones to React. At 1×, five ticks run every 50 wall-clock ms. At 10× the target is real time. Background tab throttling can slow playback.
- **src/timeline.ts** saves up to 241 checkpoints. A checkpoint captures all routing state, outstanding packets, injection credit, counters, telemetry and time. Playback records a checkpoint every 50 simulated ms and before actions. Same-time saves replace each other. Scrubbing pauses at the last retained checkpoint at or before the target, clamped to the oldest one. **Latest** returns to the most recent state while paused. Playing, stepping or editing from an earlier checkpoint discards its future. Storage is memory-only and reset on endpoint replacement.
- **src/camera.ts** projects geographic coordinates onto an orthographic globe. **src/Planet.tsx** inverts that projection to sample the Earth texture on Canvas, using bilinear interpolation, reduced detail while dragging and higher detail on release. The globe redraws on camera, size and imagery changes. Rendering cost scales with canvas pixels. The renderer first paints the base texture. At closer zoom it requests visible tiles from the 13,500 × 6,750 night grid or 8,192 × 4,096 day grid. The cache bounds decoded textures and stale camera requests cannot repaint the screen. Large views spanning more than 18 cells use the base imagery to bound memory.
- **src/WorldMap.tsx** loads a compressed Natural Earth 1:10m vector atlas on demand. A local standard parallel adjusts horizontal scale for the route latitude. The camera wraps longitude, limits vertical travel at the poles and redraws geography to the viewport bounds at each zoom. Background place labels are a population-ranked subset. Only marked routers participate in the simulation. **scripts/atlas.mjs** regenerates the atlas.
- **src/NetworkMap.tsx** interpolates packet positions between worker updates via requestAnimationFrame. Animation never changes a delivery time. Packets waiting for service stay off the moving layer. White dots are foreground packets and blue dots show other traffic.
- **src/experiment.ts** creates two independent engines. The worker runs this short comparison synchronously, so live updates can briefly pause. **src/Report.tsx** produces the comparison and local CSV.
- **src/main.tsx** connects controls, the link inspector and worker messages. **src/Instruments.tsx** renders the live charts, route, event log and sortable link table with CSV export. **tests/engine.test.mjs** imports the TypeScript engine directly using Node 24.

## Geographic graph construction

**src/places.worker.ts** decompresses the local catalog, prepares accent-insensitive names and returns up to 12 ranked matches. A 135 ms debounce limits requests and serial numbers discard stale responses. Search and hub filtering scan O(C) place records for fixed-length names and queries. The startup graph is precomputed to avoid waiting for the index. The hosted build downloads the location worker and catalog on demand. The portable HTML embeds both workers, base textures, all 104 detail tiles, the world atlas, fonts, notices and the catalog for local use.

**src/buildNetwork.ts** centers an equirectangular projection on the endpoints using the shorter longitude span. A spacing filter picks up to 15 routers, prioritizing domestic places on domestic routes and using approximate population order. Sparse regions can receive explicitly virtual relays. The map depicts geographic context. Three-character labels are local identifiers and can repeat across different networks.

**src/geography.ts** uses GeographicLib’s inverse geodesic on the WGS84 ellipsoid for direct and inter-router distances. The rendering path uses equally spaced samples along each geodesic. Packet movement follows the same samples. Globe mode adds a small visual lift. The flat map follows the projected surface. The inspector sums the distances of the current hops and reports the direct distance separately. A generated link has propagation cost round(1 + km / 155) ms. This is a teaching model. It does not discover physical cables or infer live network performance. The US classic fixtures preserve the earlier hand-authored weights.

Sort candidate edges by distance. Build a spanning tree with Kruskal's rule. For each tree edge, temporarily ignore it and find reachable vertices. If the opposite endpoint is unreachable, add the shortest unused link across the cut. Each new edge forms a cycle, and adding edges cannot create a bridge. Fill remaining slots with short links. For V routers the candidate list costs O(V²) space. Reachability scans use O(VE) time on E selected edges and run on at most O(V²) candidates. This simple implementation is bounded by the 15-router view. It does not build a graph of all 172,220 locations.

## How the model works

1. **Routing.** Build an undirected adjacency list excluding failed links. Dijkstra scans unsettled vertices in index order, updating predecessors on strict improvements. All weights are positive propagation times. The cache stores ordered source–destination paths and clears on each topology change. Every arrival looks up its next hop again.
2. **Traffic.** Each millisecond, process arrivals in stable array order before injecting traffic. An integer accumulator adds 80, 180 or 420 credits per tick and spends 1,000 per packet. Every fifth injection rotates through background endpoints. Switching the foreground endpoints affects new injections. Packets already en route keep their destinations.
3. **Service.** Each direction has its own next-free timestamp. For an arrival at time t, service starts at max(t, nextFree). It occupies 4 ms, then the packet propagates. A wait above 32 ms means all eight waiting slots are taken. Tail drop rejects the newcomer. This timestamp representation works because packets have equal service time and are served FIFO.
4. **Failure.** A cut drops queued, transmitting and propagating packets assigned to the failed link in both directions, then clears its reservations. Other packets may reroute at their next hop. A disconnected destination or exhausted hop budget causes a counted drop. Restore never resurrects lost packets.
5. **Telemetry.** Throughput counts all deliveries in the trailing simulated second. P95 uses nearest rank, sorted delay at index ceil(0.95 × count) − 1, with zero for an empty sample. Loss is cumulative lost divided by sent. Queued counts packets whose service has yet to begin. Sparklines retain 60 samples at 50 ms intervals and scale independently. The event log retains 40 entries.

### Paired experiment

Both policies start with all links up, the same endpoints and no queued traffic. Each injects the selected load of 80, 180 or 420 packets/s for 10 simulated seconds, then stops injecting and drains all outstanding packets. P50, P95 and P99 use nearest rank over all delivered packets, including background traffic. The chart groups exact millisecond counts into 32 shared bins. The table below uses 420 packets/s. The live simulator can switch policies mid-run. Its highlighted route previews the choices at the current instant without reserving capacity. Realized packet paths can differ as other packets arrive.

For destination d let D(u) be shortest propagation distance. Queue-aware forwarding admits neighbors v with D(v) < D(u) and an available waiting slot. Rank them by local wait + link propagation + D(v) + 4 ms × (1 + remaining shortest-path hops from v). If every eligible queue is full, normal admission drops the packet on the shortest link. Strict descent prevents loops on a fixed topology. The heuristic cannot see future downstream queues.

| Endpoints | Policy | Sent | Delivered | Dropped | P95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Panipat → Tokyo | Shortest | 4,200 | 3,250 | 950 | 157 ms |
| Panipat → Tokyo | Queue-aware | 4,200 | 4,200 | 0 | 67 ms |
| Panipat → Bengaluru | Shortest | 4,200 | 3,347 | 853 | 54 ms |
| Panipat → Bengaluru | Queue-aware | 4,200 | 4,200 | 0 | 31 ms |
| SFO → NYC | Shortest | 4,200 | 3,218 | 982 | 131 ms |
| SFO → NYC | Queue-aware | 4,200 | 4,200 | 0 | 83 ms |
| SFO → LAX | Shortest | 4,200 | 3,347 | 853 | 53 ms |
| SFO → LAX | Queue-aware | 4,200 | 3,347 | 853 | 53 ms |

These are reproducible model outputs. Real network performance would require measurements and calibration. In the SFO → LAX scenario only LAX itself improves the remaining propagation distance from SFO. Extra outgoing links cannot help that foreground flow under this constraint. The policies tie on drops and P95 even though background packets can differ in the full histogram.

### Complexity and engineering limits

Let V be cities, E links, P active packets, W recent deliveries, H path length, K retained path entries, B checkpoints (≤ 241) and N deliveries in a trial.

| Operation | Time | Extra storage |
| --- | --- | --- |
| Cold Dijkstra query including adjacency construction | O(V² + E) | O(V + E) |
| Cached route lookup | O(1) expected | O(H) per retained path |
| Forward one packet with a warm cache | O(E) for link lookup or neighbor scan | O(1) |
| Cut one link | O(P) filtering plus cache invalidation and route rebuild | O(P) |
| One tick before arrivals and expirations | O(P) | O(P) |
| Telemetry snapshot | O(W log W + P) plus cloned data | O(W + P) |
| Copy one simulation checkpoint, including constructor routing | O(V² + E + P + W + K) | O(E + P + W + K) additional references and records |
| Seek by scanning checkpoints | O(B) plus one copy | One simulation copy |
| Exact experiment percentile | O(N log N) | O(N) |

Each adaptive cache miss adds a graph search. Retaining all paths can cost O(V³) space. Array shifts can cost O(W) per expired sample. For large graphs, use indexed neighbors, reverse shortest-path trees per destination, a packet event heap, and a ring buffer for samples. A browser worker keeps compute off the UI thread. It provides no persistent storage or synchronized multi-user state.

## Verification

Run `npm test`. The 37 tests cover worldwide lookup, alias resolution, coordinate bounds, international date line and polar routes, regional graph generation, connectivity after every single cut in each geographic test case and the original US oracle. On the classic graph the suite compares all 225 ordered vertex pairs on the intact graph and each single-link outage against an independent Floyd–Warshall oracle (6,750 cases). Other tests cover ties, partitions, exact timings, queue limits, cache invalidation, 400 link toggles, reset, replay batching, adaptive progress and paired benchmarks. The orbit suite exercises checkpoint isolation, eviction, deterministic branching, queue-aware route previews, percentile bins, and globe and map coordinates across viewport sizes. Geographic tests check reference distances, polar and antipodal endpoints, date-line splits, the India preset zoom and packaged imagery coverage. The accounting invariant is **sent = delivered + lost + active**, including waiting packets in active. CI runs clean install, tests, offline build and benchmark on pushes and pull requests.

## Deployment

Pick one static host. Hosting requires an account with that host. No separate server, database, API keys, CORS policy or backend health endpoint is needed. Serve from the domain root. The app has a single URL and no client-side routing.

### Vercel

1. Push this directory to a Git repository, including package-lock.json and vercel.json. Exclude node_modules, dist and offline.
2. In Vercel choose **Add New → Project**, import the repository and select the directory containing package.json.
3. Select Vite, Node 24, install command `npm ci`, build command `npm run build` and output directory `dist`. Leave environment variables empty.
4. Deploy. Open the resulting URL in a signed-out window, verify the clock advances and try **Cut link**. Use a publicly accessible production URL on the résumé.

[Vercel Vite guide](https://vercel.com/docs/frameworks/frontend/vite)

### Render

1. Push the same project with render.yaml in the repository root.
2. In Render choose **New → Blueprint**, connect the repository and select the branch. Review the single static service and apply the blueprint.
3. For manual setup choose **New → Static Site** instead, connect the repo, set the build command to `npm ci && npm run build` and publish directory to `dist`. Use Node 24 as pinned in .nvmrc.
4. After deployment, open the onrender.com URL in a signed-out window. Test **Compare** and **Restore all** after cutting a link.

[Render static sites](https://render.com/docs/static-sites) · [Blueprint reference](https://render.com/docs/blueprint-spec)

## Assets and scope

Worldwide search uses [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), normalized and repacked with approximate population ordering. Countries are drawn from Natural Earth via world-atlas. All scenarios share a global basemap. The US classic scenarios use approximate fixed router coordinates and their original link weights. City coordinates are approximate. The globe uses [NASA Earth Observatory night lights](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) and a day texture distributed with earth-visualization. High-resolution daytime tiles use the [Solar System Scope Earth day map](https://www.solarsystemscope.com/textures/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source imagery is tiled, projected and shaded in the renderer. The images are static. Icons use Lucide. Fonts are Inter and IBM Plex Mono. See public/notices.txt for third-party licenses. Relay models a single globally known topology, fixed-size packets and instantaneous routing updates. It omits TCP feedback, real routing protocol exchanges and measured Internet delays.
