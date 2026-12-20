import {
  useState,
  useRef,
  useMemo,
  useCallback,
  useLayoutEffect,
  type PointerEvent,
} from "react";
import {
  Sun,
  Moon,
  Globe2,
  Map as MapIcon,
  Plus,
  Minus,
  Scan,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { type Network, distance, track } from "./geography.ts";
import { edge, type Frame } from "./engine.ts";
import { Planet, Stars } from "./Planet.tsx";
import {
  camera,
  project,
  onMap,
  flatCamera,
  projectedTrack,
} from "./camera.ts";
import { WorldMap } from "./WorldMap.tsx";
const zero = { zoom: 1, dx: 0, dy: 0 };
export function NetworkMap({
  network,
  f,
  inspect,
  focus,
  toggleFocus,
}: {
  network: Network;
  f: Frame;
  inspect: (i: number) => void;
  focus: boolean;
  toggleFocus: () => void;
}) {
  const { cities, links } = network;
  const stage = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ width: 0, height: 0 });
  const [move, setMove] = useState(zero);
  const [flat, setFlat] = useState(
    () => distance(cities[f.from], cities[f.to]) < 2500,
  );
  const [day, changeDay] = useState(false);
  const [drag, dragging] = useState(false);
  const [layers, expand] = useState(false);
  const [showLinks, toggleLinks] = useState(true),
    [tags, toggleTags] = useState(true),
    [packets, togglePackets] = useState(true);
  const pointer = useRef<{
    x: number;
    y: number;
    id: number;
    start: typeof zero;
  } | null>(null);
  const moved = useRef(false);
  const fail = useCallback(() => setFlat(true), []);
  const [hover, setHover] = useState(-1);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) resize({ width, height });
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);
  const viewport = size.width ? size : { width: 900, height: 500 };
  const chart = useMemo(
    () => flatCamera(network, viewport, move.zoom, move.dx, move.dy),
    [network, size, move],
  );
  const minZoom = flat
    ? chart.minZoom
    : Math.min(
        0.5,
        (Math.min(viewport.width, viewport.height) * 0.42) /
          camera(network, viewport, 1, 0, 0).r,
      );
  const maxZoom = flat
    ? 64
    : Math.max(
        1.6,
        Math.min(7, (day ? 3050 : 4450) / camera(network, viewport, 1, 0, 0).r),
      );
  function zoom(factor: number) {
    setMove((old) => {
      const zoom = Math.max(minZoom, Math.min(maxZoom, old.zoom * factor));
      return {
        zoom,
        dx: (old.dx * zoom) / old.zoom,
        dy: (old.dy * zoom) / old.zoom,
      };
    });
  }
  function mode(value: boolean) {
    setMove(zero);
    setFlat(value);
    expand(false);
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointer.current) return;
    moved.current = false;
    pointer.current = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      start: move,
    };
  }
  function pan(e: PointerEvent<SVGSVGElement>) {
    const press = pointer.current;
    if (press && press.id === e.pointerId) {
      const x = e.clientX - press.x,
        y = e.clientY - press.y;
      if (!moved.current && Math.hypot(x, y) < 4) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      moved.current = true;
      dragging(true);
      setHover(-1);
      setMove({
        ...press.start,
        dx: press.start.dx + x,
        dy: press.start.dy + y,
      });
    }
  }
  function up() {
    pointer.current = null;
    dragging(false);
  }
  const { width: w, height: h } = size;
  const cam = useMemo(
    () =>
      camera(
        network,
        size.width ? size : { width: 900, height: 500 },
        move.zoom,
        move.dx,
        move.dy,
      ),
    [network, size, move],
  );
  const points = useMemo(
    () => cities.map((p) => (flat ? onMap(chart, p) : project(cam, p))),
    [cam, chart, flat, cities],
  );
  const samples = useMemo(
    () => links.map(([a, b]) => track(cities[a], cities[b])),
    [links, cities],
  );
  const curves = useMemo(
    () =>
      samples.map((line, i) => {
        const [a, b] = links[i],
          start = points[a],
          end = points[b];
        const lift = flat
          ? 0
          : Math.min(44, 0.15 * Math.hypot(start.x - end.x, start.y - end.y));
        const projected = line.map((p, j) => {
          if (j === 0) return start;
          if (j === line.length - 1) return end;
          if (flat) return onMap(chart, p);
          const pos = project(cam, p);
          pos.y -= lift * Math.sin((Math.PI * j) / (line.length - 1));
          return pos;
        });
        return projectedTrack(projected, flat ? chart.r * 360 : Infinity);
      }),
    [samples, cam, flat, chart, points, links],
  );
  const sunlight = day && !flat;
  const path = f.route.path;
  const chosen = path.slice(1).map((b, i) => edge(path[i], b, links));
  const visible = (i: number) => points[i].z >= 0;
  const offscreen = (i: number) => {
    const { x, y, z } = points[i];
    return z < 0 || x < 0 || x > w || y < 0 || y > h;
  };
  const dots = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (!dots.current || !packets) return;
    const start = performance.now();
    let id = 0;
    const els = Array.from(dots.current.children);
    function draw() {
      const t =
        f.time +
        (f.paused
          ? 0
          : (Math.min(performance.now() - start, 50) * f.speed) / 10);
      for (let i = 0; i < els.length; i++) {
        const p = f.packets[i];
        const forward = links[p.link][0] === p.u;
        const progress = Math.max(
          0,
          Math.min(1, (t - p.depart) / (p.arrival - p.depart)),
        );
        const [x, y] = curves[p.link].at(forward ? progress : 1 - progress);
        els[i].setAttribute("transform", `translate(${x} ${y})`);
      }
      if (!f.paused) id = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(id);
  }, [f, curves, links, packets]);
  const label = (i: number) =>
    cities[i].name === "Custom pin"
      ? cities[i].id
      : cities[i].name.replace(" (Thanesar)", "");
  const tiny = w < 570;
  const { x: ax, y: ay } = points[f.from],
    { x: bx, y: by } = points[f.to];
  const at = hover >= 0 ? curves[hover].at(0.5) : [];
  return (
    <div
      className={"stage " + (flat ? "flat" : "") + (day && !flat ? " day" : "")}
      ref={stage}
    >
      {flat ? (
        <WorldMap cam={chart} routers={cities} tags={tags} drag={drag} />
      ) : (
        <Stars />
      )}
      {!flat && w > 0 && (
        <Planet
          width={w}
          height={h}
          cam={cam}
          day={day}
          drag={drag}
          onFail={fail}
        />
      )}
      <svg
        className={"topomap " + (drag ? "drag" : "")}
        width="100%"
        height="100%"
        onPointerDown={down}
        onPointerMove={pan}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(e) => {
          setHover(-1);
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) up();
        }}
        onDoubleClick={() => zoom(1.25)}
        aria-label="Interactive simulated network"
      >
        <defs>
          <linearGradient
            id="route"
            gradientUnits="userSpaceOnUse"
            x1={ax}
            x2={bx}
            y1={ay}
            y2={by}
          >
            <stop stopColor="#4beaff" />
            <stop offset=".5" stopColor="#71a7ff" />
            <stop offset="1" stopColor="#c49aff" />
          </linearGradient>
        </defs>
        {links.map(([a, b], i) => {
          if (!visible(a) || !visible(b)) return null;
          const down = f.down.includes(i),
            active = chosen.includes(i),
            over = hover === i;
          if (!showLinks && !active && !down) return null;
          return (
            <g
              key={i}
              className="beam"
              role="button"
              tabIndex={0}
              aria-label={"Inspect " + label(a) + " to " + label(b)}
              onClick={() => {
                if (!moved.current) inspect(i);
              }}
              onPointerEnter={() => {
                if (!drag) setHover(i);
              }}
              onPointerLeave={() => setHover(-1)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(-1)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  inspect(i);
                }
              }}
            >
              <path
                d={curves[i].d}
                stroke="transparent"
                strokeWidth="15"
                fill="none"
              />
              {sunlight && (
                <path
                  d={curves[i].d}
                  fill="none"
                  stroke="#effbff"
                  strokeOpacity={active || down || over ? 0.94 : 0.54}
                  strokeWidth={active || over ? 6.6 : down ? 4.3 : 3.25}
                  strokeDasharray={down ? "6 6" : undefined}
                />
              )}
              <path
                d={curves[i].d}
                className={active && !sunlight ? "glowing" : ""}
                fill="none"
                stroke={
                  sunlight
                    ? over
                      ? "#3b21a4"
                      : down
                        ? "#961630"
                        : active
                          ? "#071c50"
                          : "#071730"
                    : over
                      ? "white"
                      : down
                        ? "#ff795e"
                        : active
                          ? "url(#route)"
                          : "#73acff"
                }
                strokeOpacity={
                  over || down || active ? 1 : sunlight ? 0.89 : 0.49
                }
                strokeDasharray={down ? "6 6" : undefined}
                strokeWidth={
                  over
                    ? 3.8
                    : active
                      ? sunlight
                        ? 3.9
                        : 2.8
                      : down
                        ? 2.5
                        : sunlight
                          ? 1.55
                          : 1.1
                }
              />
            </g>
          );
        })}
        {packets && (
          <g ref={dots} pointerEvents="none">
            {f.packets.map((p, i) => (
              <circle
                key={i}
                r={p.focus ? (tiny ? 2.2 : 3.2) : 1.9}
                fill={
                  sunlight
                    ? p.focus
                      ? "#ffed87"
                      : "#d7edff"
                    : p.focus
                      ? "white"
                      : "#84bcff"
                }
                stroke={sunlight ? "#001334" : "none"}
                strokeWidth="1.3"
                opacity={
                  p.depart > f.time ||
                  !visible(p.u) ||
                  !visible(p.v) ||
                  (!showLinks && !p.focus)
                    ? 0
                    : 1
                }
                className={p.focus && !sunlight ? "comet" : ""}
              />
            ))}
          </g>
        )}
        {cities.map((c, i) => {
          if (!visible(i)) return null;
          const { x, y } = points[i],
            end = i === f.from || i === f.to,
            on = path.includes(i);
          if (!showLinks && !on && !end) return null;
          const color = end
            ? i === f.from
              ? "#44e5ff"
              : "#c78aff"
            : on
              ? "#8bcaff"
              : "#79afff";
          return (
            <g
              className="node"
              key={i}
              transform={`translate(${x},${y})`}
              style={{ color }}
            >
              <title>
                {[c.name, c.region, c.country].filter(Boolean).join(", ")}
              </title>
              {end && (
                <>
                  <circle
                    r={tiny ? 14 : 20}
                    className={f.paused ? "ring-static" : "ping"}
                    stroke={color}
                    fill={color}
                    fillOpacity=".15"
                  />
                  <circle
                    r={tiny ? 9 : 13}
                    stroke={color}
                    fill={color}
                    fillOpacity=".28"
                  />
                </>
              )}
              <circle
                className="node-core"
                r={end ? 7 : on ? 4.8 : 3.2}
                fill={end ? "white" : on ? "#061834" : "#bee0ff"}
                stroke={sunlight ? "#081a3d" : color}
                strokeWidth={end ? 3 : on ? 2.5 : 1.5}
              />
              {!end && on && tags && !tiny && (!flat || move.zoom > 0.54) && (
                <text className="hubname" y={24} textAnchor="middle">
                  {label(i).length > 15 ? c.id : label(i)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {tags &&
        [f.from, f.to].map((n, i) => {
          if (offscreen(n)) return null;
          const { x, y } = points[n];
          const stacked = Math.abs(ax - bx) < 135;
          const below =
            (y < 85 || (stacked && y > Math.min(ay, by))) && y < h - 72;
          // Move the lower label beside the endpoint near the viewport edge.
          const side = stacked && !below && y > Math.min(ay, by) && y >= h - 72;
          const pad = Math.min(
            w / 2,
            Math.max(60, Math.min(106, label(n).length * 4 + 28)),
          );
          const left = side ? x + (x > w / 2 ? -1 : 1) * (pad + 15) : x;
          return (
            <span
              key={i}
              className={
                "city-label " + (i ? "dest" : "") + (below ? " below" : "")
              }
              style={{
                left: Math.max(pad, Math.min(w - pad, left)),
                top: y,
                transform: side ? "translate(-50%, -50%)" : undefined,
              }}
              title={label(n)}
            >
              <i />
              <span>{label(n)}</span>
            </span>
          );
        })}
      <div className="vignette" />
      {hover !== -1 && !drag && (
        <div
          className="hoverinfo"
          style={{
            left: Math.max(105, Math.min(w - 105, at[0])),
            top: Math.max(110, at[1]),
          }}
        >
          <b>
            {cities[links[hover][0]].id} ↔ {cities[links[hover][1]].id}
          </b>{" "}
          · {links[hover][2]} ms
          <br />
          {f.down.includes(hover)
            ? "Out of service"
            : f.packets.filter((p) => p.link === hover).length +
              " packets"}{" "}
          · Click to inspect
        </div>
      )}
      <div className="view-actions">
        <div className="glass segmented">
          <button aria-pressed={!flat} onClick={() => mode(false)}>
            <Globe2 />
            Globe
          </button>
          <button aria-pressed={flat} onClick={() => mode(true)}>
            <MapIcon />
            Map
          </button>
        </div>
        <div className="layertools">
          {!flat && (
            <button
              className="glass icon"
              title={day ? "Night imagery" : "Day imagery"}
              aria-label="Toggle daylight"
              onClick={() => {
                if (!day) {
                  const limit = Math.max(
                    1.6,
                    Math.min(7, 3050 / camera(network, viewport, 1, 0, 0).r),
                  );
                  if (move.zoom > limit) zoom(limit / move.zoom);
                }
                changeDay(!day);
              }}
            >
              {day ? <Moon /> : <Sun />}
            </button>
          )}
          <button
            aria-label="Map layers"
            className="glass icon"
            aria-expanded={layers}
            title="Map layers"
            onClick={() => expand(!layers)}
          >
            <Layers />
          </button>
          <button
            className="glass icon"
            title={focus ? "Exit focus mode" : "Focus mode"}
            aria-label="Focus mode"
            onClick={toggleFocus}
          >
            {focus ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      {layers && (
        <div className="layers glass">
          {["Network links", "Route labels", "Packets"].map((label, i) => (
            <label key={i}>
              {label}
              <input
                type="checkbox"
                checked={[showLinks, tags, packets][i]}
                onChange={(e) =>
                  [toggleLinks, toggleTags, togglePackets][i](e.target.checked)
                }
              />
            </label>
          ))}
        </div>
      )}
      <div className="zoom glass">
        <button
          aria-label="Zoom in"
          disabled={move.zoom >= maxZoom - 1e-7}
          onClick={() => zoom(1.28)}
        >
          <Plus />
        </button>
        <button
          aria-label="Zoom out"
          disabled={move.zoom <= minZoom + 1e-12}
          onClick={() => zoom(1 / 1.28)}
        >
          <Minus />
        </button>
        <button
          aria-label="Recenter"
          title="Recenter"
          onClick={() => setMove(zero)}
        >
          <Scan />
        </button>
      </div>
      {(offscreen(f.from) || offscreen(f.to)) && w > 0 && (
        <button className="findroute glass" onClick={() => mode(true)}>
          <LocateFixed />
          Fit route
        </button>
      )}
    </div>
  );
}
