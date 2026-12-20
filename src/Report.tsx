import {
  Download,
  ArrowRight,
  Route,
  Split,
  ChartNoAxesColumn,
} from "lucide-react";
import { duration, type Comparison } from "./experiment.ts";
import { loads } from "./engine.ts";
import { coords, type Network } from "./geography.ts";
export function Report({
  result,
  network,
}: {
  result: Comparison;
  network: Network;
}) {
  const label = (i: number) => network.cities[i].id;
  const title = (i: number) =>
    network.cities[i].name === "Custom pin"
      ? coords(network.cities[i])
      : network.cities[i].name;
  const { from, to, rows } = result;
  const csv = [
    "from,to,from_lat,from_lon,to_lat,to_lon,policy,load_pps,duration_s,sent,delivered,dropped,p50_ms,p95_ms,p99_ms",
    ...rows.map((r) =>
      [
        ...[from, to].map(
          (i) => '"' + network.cities[i].name.replaceAll('"', '""') + '"',
        ),
        network.cities[from].lat,
        network.cities[from].lon,
        network.cities[to].lat,
        network.cities[to].lon,
        r.policy,
        loads[result.load],
        duration,
        r.sent,
        r.delivered,
        r.dropped,
        r.p50,
        r.p95,
        r.p99,
      ].join(","),
    ),
  ].join("\r\n");
  const step = Math.max(
    1,
    Math.ceil(Math.max(...rows.map((r) => r.distribution.length)) / 32),
  );
  const cohorts = rows.map((r) =>
    Array.from({ length: 32 }, (_, i) =>
      r.distribution
        .slice(i * step, (i + 1) * step)
        .reduce((n, count) => n + count, 0),
    ),
  );
  const peak = Math.max(1, ...cohorts.flat());
  return (
    <div className="report">
      <div className="report-route">
        <h2>
          {title(from)} <ArrowRight /> {title(to)}
        </h2>
        <span>{rows[0].sent.toLocaleString("en-US")} packets per run</span>
      </div>
      <div className="results">
        {rows.map((r, i) => {
          const rate = (100 * r.delivered) / r.sent;
          return (
            <article className="result" key={i}>
              <h2>
                {i ? <Split /> : <Route />}
                {i ? "Queue-aware" : "Shortest path"}
              </h2>
              <div className="score">
                {rate.toFixed(2)}
                <span>%</span>
                <small>delivered</small>
              </div>
              <div className="track">
                <div style={{ width: rate + "%" }} />
              </div>
              <dl>
                {[
                  ["Delivered", r.delivered],
                  ["Dropped", r.dropped],
                  ["P95 latency", r.p95 + " ms"],
                ].map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          );
        })}
      </div>
      <article className="box distribution">
        <div className="boxhead">
          <h2>
            <ChartNoAxesColumn />
            Latency distribution
          </h2>
          <div className="legends">
            <span>Shortest</span>
            <span>Queue-aware</span>
          </div>
        </div>
        <div className="plot">
          <small>{peak} packets</small>
          <div className="columns">
            {cohorts[0].map((_, i) => (
              <div
                key={i}
                title={`${i * step}–${(i + 1) * step - 1} ms · Shortest: ${cohorts[0][i]} · Queue-aware: ${cohorts[1][i]}`}
              >
                {cohorts.map((c, j) => (
                  <i key={j} style={{ height: (100 * c[i]) / peak + "%" }} />
                ))}
              </div>
            ))}
          </div>
          <div className="ticks">
            {[0, 8, 16, 24, 32].map((i) => (
              <code key={i}>{step * i} ms</code>
            ))}
          </div>
        </div>
        <div className="percentiles">
          {["P50", "P95", "P99"].map((label, i) => (
            <div key={label}>
              <small>{label}</small>
              {rows.map((r, j) => (
                <b key={j}>{[r.p50, r.p95, r.p99][i]} ms</b>
              ))}
            </div>
          ))}
        </div>
      </article>
      <div className="reportFoot">
        <p>
          Each trial starts with empty queues and all links up. Latency includes
          every delivered packet after the queues drain. Red segments show
          drops. Live traffic stays separate.
        </p>
        <a
          className="download"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
          download={`relay-${label(from)}-${label(to)}-${loads[result.load]}.csv`}
        >
          <Download />
          Export CSV
        </a>
      </div>
    </div>
  );
}
