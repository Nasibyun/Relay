import { Simulation, type Command, type Graph } from "./engine.ts";
export type Playback =
  Command | { type: "seek"; time: number } | { type: "latest" };
export const maxFrames = 241;
// Keep exact pre-action checkpoints and a 50 ms cadence for normal playback.
export class Timeline {
  sim: Simulation;
  private frames: Simulation[] = [];
  private cursor = -1;
  constructor(graph: Graph, previous?: Simulation) {
    this.sim = new Simulation(graph);
    if (previous) {
      this.sim.load = previous.load;
      this.sim.speed = previous.speed;
      this.sim.paused = previous.paused;
      this.sim.adaptive = previous.adaptive;
    }
    this.advance(1000);
  }
  private save() {
    const last = this.frames.at(-1);
    if (last?.time === this.sim.time) this.frames.pop();
    this.frames.push(this.sim.fork());
    if (this.frames.length > maxFrames) this.frames.shift();
  }
  advance(ms: number) {
    while (ms > 0) {
      const dt = Math.min(ms, 50 - (this.sim.time % 50));
      this.sim.advance(dt);
      if (this.sim.time % 50 === 0) this.save();
      ms -= dt;
    }
  }
  command(c: Playback) {
    if (c.type === "seek" || c.type === "latest") {
      if (this.cursor === -1) this.save();
      const time = c.type === "latest" ? Infinity : c.time;
      let k = this.frames.length - 1;
      while (k > 0 && this.frames[k].time > time) k--;
      this.sim = this.frames[k].fork();
      this.sim.paused = true;
      this.cursor = k === this.frames.length - 1 ? -1 : k;
      return;
    }
    if (this.cursor !== -1) {
      this.frames.splice(this.cursor + 1);
      this.cursor = -1;
      this.sim.log("Resumed from checkpoint", "ok");
    }
    if (c.type === "reset") {
      this.frames = [];
      this.sim = new Simulation(this.sim.graph);
      this.advance(1000);
      return;
    }
    this.save();
    this.sim.command(c);
  }
  snapshot() {
    return {
      ...this.sim.snapshot(),
      earliest: this.frames[0].time,
      latest: Math.max(this.sim.time, this.frames.at(-1)!.time),
      rewound: this.cursor !== -1,
    };
  }
}
export type View = ReturnType<Timeline["snapshot"]>;
