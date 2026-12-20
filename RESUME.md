## Relay — Packet Routing & Congestion Simulator

TypeScript, React, Web Workers, Canvas, SVG, Vite, Tailwind CSS

- Built a deterministic packet simulator with offline search across 172,220 locations, separate Web Workers for graph generation and packet processing, and rewindable playback across 241 checkpoints.
- Generated resilient networks with Kruskal’s algorithm and bridge checks, validating cached Dijkstra routing against Floyd–Warshall across 6,750 cases.
- Compared two routing policies on identical 4,200-packet Panipat–Tokyo simulations, reducing drops from 950 to 0 and P95 delivery latency from 157 to 67 ms with queue-aware forwarding.
