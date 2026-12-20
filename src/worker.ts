import type { Graph } from "./engine.ts";
import { Timeline, type Playback } from "./timeline.ts";
import { compare } from "./experiment.ts";
let run: Timeline | undefined;
let version = 0;
const publish = () => postMessage({ version, frame: run!.snapshot() });
onmessage = ({
  data,
}: MessageEvent<
  | Playback
  | { type: "compare"; load: number }
  | { type: "network"; graph: Graph; version: number }
>) => {
  if (data.type === "network") {
    version = data.version;
    run = new Timeline(data.graph, run?.sim);
  } else if (!run) return;
  else if (data.type === "compare") {
    const s = run.sim;
    postMessage({ version, report: compare(s.from, s.to, s.graph, data.load) });
    return;
  } else run.command(data);
  publish();
};
setInterval(() => {
  if (run && !run.sim.paused) {
    run.advance(run.sim.speed * 5);
    publish();
  }
}, 50);
