import { distance, formatKm } from "./geography.ts";
import {
  Activity,
  Timer,
  Radio,
  TriangleAlert,
  ChevronRight,
  Download,
  RadioTower,
  Terminal,
  GitBranch,
} from "lucide-react";
import { useState } from "react";
import { edge, type Frame } from "./engine.ts";
import type { Network } from "./geography.ts";
export const clock = (t: number) =>
  `${Math.floor(t / 60000)
    .toString()
    .padStart(2, "0")}:${Math.floor((t / 1000) % 60)
    .toString()
    .padStart(2, "0")}.${String(t % 1000).padStart(3, "0")}`;
const data = [
  {
    title: "Throughput",
    icon: Activity,
    unit: "pkt/s",
    tint: "#48d7ff",
    index: 0,
    hint: "Deliveries in the last simulated second",
  },
  {
    title: "P95 latency",
    icon: Timer,
    unit: "ms",
    tint: "#ac91ff",
    index: 1,
    hint: "95th percentile of delivery delays in the last second. Zero when empty.",
  },
  {
    title: "In flight",
    icon: Radio,
    unit: "packets",
    tint: "#3de2b0",
    index: 4,
    hint: "All active packets, including queued packets",
  },
  {
    title: "Packet loss",
    icon: TriangleAlert,
    unit: "%",
    tint: "#ffa765",
    index: 2,
    hint: "All losses as a percentage of injections",
  },
];
export function Spark({
  values,
  tint,
  id,
  large = false,
}: {
  values: number[];
  tint: string;
  id: string;
  large?: boolean;
}) {
  const w = large ? 500 : 240,
    h = large ? 118 : 45;
  const max = Math.max(...values),
    min = Math.min(...values),
    range = max - min || 1;
  const pts = values.map((v, i) => [
    (i * (w - 4)) / Math.max(1, values.length - 1) + 2,
    h - 5 - ((v - min) / range) * (h - 12),
  ]);
  const line = pts
    .map(([x, y], i) =>
      i === 0
        ? "M" + x + "," + y
        : `C${(x + pts[i - 1][0]) / 2} ${pts[i - 1][1]} ${(x + pts[i - 1][0]) / 2} ${y} ${x} ${y}`,
    )
    .join(" ");
  return (
    <svg
      className="spark"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={tint} stopOpacity=".36" />
          <stop offset="1" stopColor={tint} stopOpacity=".01" />
        </linearGradient>
      </defs>
      {large &&
        [0, 1, 2, 3].map((n) => (
          <line
            key={n}
            x1="0"
            x2={w}
            y1={5 + (n * (h - 10)) / 3}
            y2={5 + (n * (h - 10)) / 3}
            stroke="#ffffff15"
            strokeDasharray="4 4"
          />
        ))}
      <path
        d={line + " L" + (w - 2) + " " + h + " L2 " + h + "Z"}
        fill={"url(#" + id + ")"}
      />
      <path
        d={line}
        fill="none"
        stroke={tint}
        strokeWidth={large ? 2 : 1.7}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Metrics({ f, big = false }: { f: Frame; big?: boolean }) {
  return (
    <div className={"metrics " + (big ? "big" : "")}>
      {data.map(({ title, icon: Icon, unit, tint, index, hint }) => {
        const values = f.history.map((row) => row[index]);
        if (f.time % 50 !== 0) values.push(f.metrics[index]);
        if (values.length === 1) values.push(values[0]);
        return (
          <div
            key={index}
            title={hint}
            className="metric"
            style={{ "--tint": tint } as React.CSSProperties}
          >
            <div className="mhead">
              <Icon />
              {title}
            </div>
            <div className="reading">
              <strong>{f.metrics[index].toFixed(index === 2 ? 2 : 0)}</strong>
              <small>{unit}</small>
            </div>
            <Spark
              values={values}
              tint={tint}
              id={"metric" + index}
              large={big}
            />
            {big && (
              <div className="range">
                <span>Min {+Math.min(...values).toFixed(2)}</span>
                <span>Max {+Math.max(...values).toFixed(2)}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
type Props = { f: Frame; network: Network; inspect: (i: number) => void };
export function RoutePanel({ f, network, inspect }: Props) {
  const { path, cost } = f.route;
  const { cities, links } = network;
  return (
    <article className="box routePanel">
      <div className="boxhead">
        <h2>
          <GitBranch />
          {f.adaptive ? "Route preview" : "Route inspector"}
        </h2>
        <small>{path.length ? cost + " ms propagation" : "Disconnected"}</small>
      </div>
      <div className="steps">
        {path.map((i, j) => {
          const link = j ? edge(i, path[j - 1], links) : -1;
          const city = cities[i];
          return (
            <div
              key={i}
              className={
                "hop " +
                (j === 0 ? "source" : j === path.length - 1 ? "end" : "")
              }
            >
              <i />
              <div
                className="name"
                title={[city.name, city.region, city.country]
                  .filter(Boolean)
                  .join(", ")}
              >
                {city.name}
              </div>
              <code>{city.id}</code>
              {j === 0 ? (
                <small>Origin</small>
              ) : (
                <button
                  title="Inspect incoming link"
                  onClick={() => inspect(link)}
                >
                  +{links[link][2]} ms <ChevronRight />
                </button>
              )}
            </div>
          );
        })}
        {!path.length && <p>Restore a link to reconnect the endpoints.</p>}
      </div>
      {path.length > 0 && (
        <p className="routeDistance">
          Direct {formatKm(distance(cities[f.from], cities[f.to]))} · Via
          routers{" "}
          {formatKm(
            path
              .slice(1)
              .reduce(
                (total, id, k) => total + distance(cities[path[k]], cities[id]),
                0,
              ),
          )}
        </p>
      )}
      {f.adaptive && (
        <p>
          Preview uses current queues. Each packet chooses again at each hop.
        </p>
      )}
    </article>
  );
}
export function EventLog({ f }: { f: Frame }) {
  return (
    <article className="box log">
      <div className="boxhead">
        <h2>
          <Terminal />
          Event log
        </h2>
        <small>Newest first</small>
      </div>
      <div className="logbody">
        {f.events.map((e, i) => (
          <div className={e.kind} key={i}>
            <code>{clock(e.time)}</code>
            <i />
            {e.message}
          </div>
        ))}
      </div>
      <div className="logfoot">
        {f.delivered.toLocaleString("en-US")} delivered <span>·</span>{" "}
        {f.lost.toLocaleString("en-US")} lost <span>·</span> {f.metrics[3]}{" "}
        queued
      </div>
    </article>
  );
}
export function Analysis({ f, network, inspect }: Props) {
  const [sort, order] = useState("name");
  const rows = network.links.map(([a, b, ms], i) => ({
    i,
    name: network.cities[a].name + " ↔ " + network.cities[b].name,
    ms,
    down: f.down.includes(i),
    active: f.packets.filter((p) => p.link === i).length,
    admitted: f.admitted[i],
    rejected: f.rejected[i],
  }));
  rows.sort((a, b) =>
    sort === "name"
      ? a.name.localeCompare(b.name)
      : sort === "active"
        ? b.active - a.active
        : sort === "loss"
          ? b.rejected - a.rejected
          : sort === "delay"
            ? b.ms - a.ms
            : b.admitted - a.admitted,
  );
  const csv = [
    "sim_ms,sent,delivered,lost,active,queued,throughput_pps,p95_ms,loss_pct",
    [
      f.time,
      f.sent,
      f.delivered,
      f.lost,
      f.metrics[4],
      f.metrics[3],
      ...f.metrics.slice(0, 3),
    ].join(","),
    "",
    "link_id,source,destination,delay_ms,status,active,admitted,overflow",
    ...rows.map((r) =>
      [
        r.i,
        ...network.links[r.i].slice(0, 2).map((i) => network.cities[i].id),
        r.ms,
        r.down ? "down" : "up",
        r.active,
        r.admitted,
        r.rejected,
      ].join(","),
    ),
  ].join("\r\n");
  return (
    <div className="content analytics">
      <div className="pageTitle">
        <div>
          <h1>Network analytics</h1>
          <p>
            Last {(f.history.length * 0.05).toFixed(2)} simulated seconds ·
            Samples every 50 ms
          </p>
        </div>
        <a
          className="soft"
          download={"relay-" + f.time + ".csv"}
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
        >
          <Download />
          Snapshot CSV
        </a>
      </div>
      <Metrics big f={f} />
      <div className="tally">
        {[
          ["Injected", f.sent],
          ["Delivered", f.delivered],
          ["Queued", f.metrics[3]],
          ["Queue drops", f.overflow],
          ["Link drops", f.severed],
          ["No path / TTL", f.unreachable],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v.toLocaleString("en-US")}</b>
          </div>
        ))}
      </div>
      <article className="box">
        <div className="boxhead">
          <h2>
            <RadioTower />
            Link activity
          </h2>
          <select
            value={sort}
            aria-label="Sort links"
            onChange={(e) => order(e.target.value)}
          >
            <option value="name">Link name</option>
            <option value="active">Most active</option>
            <option value="loss">Most drops</option>
            <option value="delay">Highest delay</option>
            <option value="total">Most admissions</option>
          </select>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "Link",
                  "Status",
                  "Delay",
                  "Active",
                  "Admitted",
                  "Queue drops",
                  "",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.i} onClick={() => inspect(r.i)}>
                  <td>
                    <button>{r.name}</button>
                  </td>
                  <td className={r.down ? "bad" : "ok"}>
                    {r.down ? "Down" : "Up"}
                  </td>
                  <td>{r.ms} ms</td>
                  <td>{r.active}</td>
                  <td>{r.admitted}</td>
                  <td>{r.rejected}</td>
                  <td>
                    <ChevronRight />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
