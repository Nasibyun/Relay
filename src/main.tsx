import { useEffect, useRef, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Orbit,
  FlaskConical,
  BookOpen,
  ChevronDown,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Zap,
  X,
  GitCompareArrows,
  RefreshCw,
  Route,
  Network,
  ChartNoAxesCombined,
  Globe2,
  Cable,
  Clock3,
  CircleHelp,
  ArrowUpRight,
} from "lucide-react";
import { Locations, initial } from "./Locations.tsx";
import { NetworkMap } from "./NetworkMap.tsx";
import { distance, formatKm, type Network as GraphView } from "./geography.ts";
import { type Comparison, stress } from "./experiment.ts";
import { type Playback, type View } from "./timeline.ts";
import { loads, serviceMs, queueSlots } from "./engine.ts";
import {
  Metrics,
  Analysis,
  EventLog,
  RoutePanel,
  clock,
} from "./Instruments.tsx";
import { Report } from "./Report.tsx";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import SimulationWorker from "./worker.ts?worker&inline";
const worker = new SimulationWorker();
const send = (cmd: Playback) => worker.postMessage(cmd);
const pause = () => send({ type: "pause" });
function PlaybackBar({ f }: { f: View }) {
  return (
    <div className="playback" role="group" aria-label="Simulation playback">
      <button
        className="play"
        title={f.paused ? "Play (space)" : "Pause (space)"}
        aria-label={f.paused ? "Resume" : "Pause"}
        onClick={pause}
      >
        {f.paused ? (
          <Play fill="currentColor" />
        ) : (
          <Pause fill="currentColor" />
        )}
      </button>
      <button
        title="Step 10 ms"
        aria-label="Step"
        onClick={() => send({ type: "step" })}
      >
        <StepForward />
      </button>
      <button
        title="Reset this network"
        aria-label="Reset"
        onClick={() => send({ type: "reset" })}
      >
        <RotateCcw />
      </button>
      <span className="divider" />
      <code>{clock(f.time)}</code>
      <input
        type="range"
        onKeyDown={(e) => {
          if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
            e.preventDefault();
            send({
              type: "seek",
              time: f.time + (e.key === "ArrowRight" ? 50 : -1),
            });
          }
        }}
        aria-label="Rewind simulation"
        min={f.earliest}
        max={f.latest}
        step="1"
        value={f.time}
        style={
          {
            "--progress":
              (100 * (f.time - f.earliest)) /
                Math.max(1, f.latest - f.earliest) +
              "%",
          } as React.CSSProperties
        }
        onChange={(e) => send({ type: "seek", time: +e.target.value })}
        title="Drag to rewind. Play or edit to branch."
      />
      {f.rewound ? (
        <button
          className="latest"
          title="Jump to the latest state"
          onClick={() => send({ type: "latest" })}
        >
          Latest
        </button>
      ) : (
        <label className="speed">
          {f.speed}× <ChevronDown />
          <select
            value={f.speed}
            aria-label="Playback speed"
            onChange={(e) => send({ type: "speed", value: +e.target.value })}
          >
            {[1, 2, 5, 10].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
function Controls({
  f,
  network,
  change,
  compare,
}: {
  f: View;
  network: GraphView;
  change: (n: GraphView) => void;
  compare: () => void;
}) {
  const hops = f.route.path.length - 1;
  const km = distance(network.cities[f.from], network.cities[f.to]);
  return (
    <aside className="setup glass">
      <Locations
        from={f.from}
        to={f.to}
        change={change}
        network={network}
        swap={() => send({ type: "from", value: f.to })}
      />
      <div className="summary">
        <span title="Direct distance on the WGS84 ellipsoid">
          <Globe2 />
          {formatKm(km)}
        </span>
        <span>
          <Network />
          {hops < 0 ? "Offline" : hops + " hop" + (hops === 1 ? "" : "s")}
        </span>
        <span title="Simulated propagation only">
          <Clock3 />
          {hops < 0 ? "—" : f.route.cost + " ms"}
        </span>
      </div>
      <div className="division" />
      <label className="field">
        Routing policy
        <span className="choice">
          <Route />
          <select
            value={f.adaptive ? "queue" : "short"}
            aria-label="Routing policy"
            onChange={(e) =>
              send({ type: "policy", adaptive: e.target.value === "queue" })
            }
          >
            <option value="short">Dijkstra · Shortest path</option>
            <option value="queue">Queue-aware</option>
          </select>
          <ChevronDown />
        </span>
      </label>
      <div className="field traffic">
        <div>
          Traffic load <code>{loads[f.load]} pkt/s</code>
        </div>
        <div className="trafficLevels">
          {["Light", "Normal", "Stress"].map((s, i) => (
            <button
              aria-pressed={f.load === i}
              onClick={() => send({ type: "load", value: i })}
              key={s}
            >
              <i className={"bars level" + i}>
                <i />
                <i />
                <i />
              </i>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="pairbuttons">
        <button
          className="danger"
          disabled={hops < 1}
          onClick={() => send({ type: "cut" })}
        >
          <Zap />
          Cut link
        </button>
        <button
          className="primary"
          aria-label="Compare routing policies"
          onClick={compare}
        >
          <GitCompareArrows />
          Compare
        </button>
      </div>
      {f.down.length > 0 && (
        <button className="restore" onClick={() => send({ type: "heal" })}>
          <RefreshCw />
          Restore all · {f.down.length} down
        </button>
      )}
      <PlaybackBar f={f} />
    </aside>
  );
}
function Guide() {
  return (
    <div className="guide copy">
      <b>Explore the network</b>
      <p>
        Pick either endpoint to search by city, enter coordinates, or drop a
        pin. Drag the globe to rotate, use + and − to zoom, or switch to Map for
        a close route. The network is simulated using geographic distance. Short
        labels are local node IDs.
      </p>
      <b>Break a link</b>
      <p>
        Click an arc to see both directions, or use Cut link to disable a middle
        hop. Packets on a failed link are lost. Other packets reroute at their
        next hop. Restore all heals the network.
      </p>
      <b>Try another policy</b>
      <p>
        Choose Stress. Each direction serves 250 packets/s and holds eight
        waiting packets. Queue-aware forwarding uses local waits to avoid
        bottlenecks. Highlighted links preview the current choice. Individual
        packets may diverge.
      </p>
      <b>Rewind and branch</b>
      <p>
        At the bottom of Route setup, drag the timeline back to review up to 241
        checkpoints. Latest returns to the tip while paused. Playing, stepping
        or changing simulation settings in the past replaces later history.
        Reset clears the run. Changing cities starts fresh.
      </p>
      <b>Read the telemetry</b>
      <p>
        At 1× the target is 100 simulated ms per wall second. Step advances 10
        ms. Throughput and P95 cover all deliveries in the last simulated
        second. Empty samples show zero. Route delay excludes queues and 4 ms
        per transmission. Loss is cumulative.
      </p>
      <b>Shortcuts</b>
      <p>
        Space plays or pauses. F toggles focus. Escape closes a dialog or leaves
        focus mode. Use Experiments to run repeatable comparisons.
      </p>
    </div>
  );
}
function App() {
  const [f, set] = useState<View>(),
    [error, fail] = useState(false);
  const [network, setNetwork] = useState<GraphView>(initial),
    [page, navigate] = useState(0),
    [focus, setFocus] = useState(false);
  const pending = useRef(initial),
    serial = useRef(0);
  const [result, report] = useState<Comparison>(),
    [trial, chooseTrial] = useState(stress);
  const guide = useRef<HTMLDialogElement>(null),
    detail = useRef<HTMLDialogElement>(null);
  const [link, selectLink] = useState(0);
  const inspect = (i: number) => {
    selectLink(i);
    detail.current?.showModal();
  };
  const change = useCallback((n: GraphView) => {
    pending.current = n;
    const { cities, links, from, to } = n;
    worker.postMessage({
      type: "network",
      version: ++serial.current,
      graph: { cities, links, from, to },
    });
  }, []);
  const tab = (i: number) => {
    setFocus(false);
    navigate(i);
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const startup = window.setTimeout(() => fail(true), 12000);
    worker.onmessage = (e) => {
      window.clearTimeout(startup);
      if (e.data.version !== serial.current) return;
      if (e.data.report) report(e.data.report);
      else {
        setNetwork(pending.current);
        set(e.data.frame);
      }
    };
    worker.onerror = () => fail(true);
    change(initial);
    return () => window.clearTimeout(startup);
  }, [change]);
  useEffect(() => {
    if (page === 2 && f) {
      report(undefined);
      worker.postMessage({ type: "compare", load: trial });
    }
  }, [page, trial, f?.from, f?.to, network]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.repeat
      )
        return;
      if (e.key === "Escape") setFocus(false);
      if (e.code === "KeyF" && page === 0) {
        setFocus((v) => !v);
        return;
      }
      if (
        (e.target as Element)?.closest('button,input,select,a,[role="button"]')
      )
        return;
      if (e.code === "Space" && page !== 2) {
        e.preventDefault();
        pause();
      }
    }
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [page]);
  if (error)
    return (
      <main>
        Simulation stopped.{" "}
        <button onClick={() => location.reload()}>Reload</button>
      </main>
    );
  if (!f)
    return (
      <div className="boot">
        <img src="/relay.svg" width="48" alt="" />
        Starting Relay…
      </div>
    );
  const { cities, links } = network;
  const [a, b, ms] = links[link] || links[0];
  const up = !f.down.includes(link);
  return (
    <div className={focus ? "focused" : ""}>
      <header>
        <div className="headerbar">
          <div className="brand">
            <img src="/relay.svg" alt="" width="39" />
            Relay
          </div>
          <nav>
            {["Simulator", "Analytics", "Experiments"].map((name, i) => {
              const Icon = [Orbit, ChartNoAxesCombined, FlaskConical][i];
              return (
                <button
                  key={name}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => tab(i)}
                >
                  <Icon />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="rightnav">
            <button
              className={"status " + (f.paused ? "paused" : "")}
              onClick={pause}
              title={f.paused ? "Resume simulation" : "Pause simulation"}
            >
              <i />
              {f.rewound ? "Rewound" : f.paused ? "Paused" : "Live"}
            </button>
            <span className="divider" />
            <button
              className="guideBtn"
              aria-label="Guide"
              onClick={() => guide.current?.showModal()}
            >
              <CircleHelp />
              <span>Guide</span>
            </button>
          </div>
        </div>
      </header>
      {page === 0 ? (
        <main>
          <section className="scene">
            <div className="view">
              <NetworkMap
                key={serial.current}
                network={network}
                f={f}
                inspect={inspect}
                focus={focus}
                toggleFocus={() => setFocus((v) => !v)}
              />
            </div>
            <Controls
              f={f}
              network={network}
              change={change}
              compare={() => {
                chooseTrial(stress);
                tab(2);
              }}
            />
          </section>
          <section className="content telemetry">
            <div className="stripTitle">
              <h2>
                <Activity />
                Live telemetry
              </h2>
              <button className="textAction" onClick={() => tab(1)}>
                View analytics <ArrowUpRight />
              </button>
            </div>
            <Metrics f={f} />
            <div className="panels">
              <RoutePanel f={f} network={network} inspect={inspect} />
              <EventLog f={f} />
            </div>
          </section>
        </main>
      ) : page === 1 ? (
        <Analysis f={f} network={network} inspect={inspect} />
      ) : (
        <div className="content experiments">
          <div className="pageTitle">
            <div>
              <h1>Routing experiments</h1>
              <p>
                Compare how two policies handle the same ten seconds of
                simulated traffic.
              </p>
            </div>
            <button className="soft" onClick={() => tab(0)}>
              <Route />
              Edit route
            </button>
          </div>
          <div className="trialControls">
            <span>Offered load</span>
            {loads.map((load, i) => (
              <button
                key={load}
                aria-pressed={trial === i}
                onClick={() => chooseTrial(i)}
              >
                {load} pkt/s
              </button>
            ))}
          </div>
          {result && result.load === trial ? (
            <Report result={result} network={network} />
          ) : (
            <p>Replaying identical traffic…</p>
          )}
        </div>
      )}
      <footer>
        Simulated network <span>·</span> NASA Earth Observatory <span>·</span>{" "}
        <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
          GeoNames
        </a>{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>{" "}
        <span>·</span> Natural Earth <span>·</span>{" "}
        <a
          href="https://www.solarsystemscope.com/textures/"
          target="_blank"
          rel="noreferrer"
        >
          Solar System Scope
        </a>{" "}
        · CC BY 4.0
      </footer>
      <dialog ref={guide} aria-label="Guide">
        <h2>
          <BookOpen />
          Relay guide
          <button
            className="icon"
            aria-label="Close"
            onClick={() => guide.current?.close()}
          >
            <X />
          </button>
        </h2>
        <Guide />
      </dialog>
      <dialog ref={detail} aria-label="Link inspector">
        <h2>
          <Cable />
          Link inspector
          <button
            className="icon"
            aria-label="Close inspector"
            onClick={() => detail.current?.close()}
          >
            <X />
          </button>
        </h2>
        <div className="copy detail">
          <h3>
            {cities[a].name} ↔ {cities[b].name}
          </h3>
          <p className={up ? "ok" : "bad"}>
            {up ? "Operational" : "Link down"} · {ms} ms propagation
          </p>
          <p>
            {formatKm(distance(cities[a], cities[b]))} between router
            coordinates · {serviceMs} ms per transmission
          </p>
          {[a, b].map((n, j) => {
            const list = f.packets.filter((p) => p.link === link && p.u === n);
            const waiting = list.filter((p) => p.depart > f.time).length;
            return (
              <div className="lane" key={n}>
                <b>
                  {cities[n].id} → {cities[j ? a : b].id}
                </b>
                <span>
                  {list.length - waiting} in transit · {waiting} waiting
                </span>
                <div>
                  {Array.from({ length: queueSlots }, (_, k) => (
                    <i key={k} className={k < waiting ? "filled" : ""} />
                  ))}
                </div>
              </div>
            );
          })}
          <p>
            {f.admitted[link]} admitted · {f.rejected[link]} queue drops ·{" "}
            {1000 / serviceMs} pkt/s per direction
          </p>
          <button
            className={up ? "danger" : "primary"}
            onClick={() => send({ type: "link", value: link })}
          >
            {up ? <Zap /> : <RefreshCw />}
            {up ? "Cut this link" : "Restore link"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
