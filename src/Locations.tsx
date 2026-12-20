import { useState, useRef, useEffect } from "react";
import {
  Globe2,
  MapPin,
  Search,
  ArrowUpDown,
  Route as RouteIcon,
  ChevronDown,
  X,
  LocateFixed,
} from "lucide-react";
import {
  coords,
  describe,
  distance,
  place,
  presets,
  shortcuts,
  type Network,
  type Place,
} from "./geography.ts";
import outline from "./outline.json";
import PlacesWorker from "./places.worker.ts?worker";
import { original } from "./engine.ts";
import cities from "./cities.json";
import india from "./india.json";
import orbit from "./orbit.json";
export const initial: Network = orbit;
const classic: Network = { ...original, cities, classic: true };
let finder: Worker;
export function Locations({
  network,
  from,
  to,
  change,
  swap,
}: {
  network: Network;
  from: number;
  to: number;
  change: (n: Network) => void;
  swap: () => void;
}) {
  const [target, choose] = useState(0),
    [query, search] = useState(""),
    [results, show] = useState<Place[]>(shortcuts),
    [status, setStatus] = useState(""),
    [waiting, busy] = useState(false);
  const [pin, setPin] = useState<Place>();
  const modal = useRef<HTMLDialogElement>(null),
    field = useRef<HTMLInputElement>(null),
    serial = useRef(0);
  const current = [network.cities[from], network.cities[to]];

  function request(payload: { pair?: Place[]; query?: string }) {
    const id = ++serial.current;
    try {
      finder ??= new PlacesWorker();
      finder.onerror = () => {
        busy(false);
        setStatus("Location data could not load. Reload Relay to retry.");
      };
      finder.onmessage = ({ data }) => {
        if (data.id !== serial.current) return;
        busy(false);
        if (data.error) {
          setStatus(data.error);
          return;
        }
        if (data.network) {
          change(data.network);
          modal.current?.close();
          setStatus("");
          return;
        }
        show(data.results);
        setStatus(
          data.results.length
            ? ""
            : "No match. Try another spelling, tap the map, or enter latitude, longitude.",
        );
      };
      finder.postMessage({ ...payload, id });
    } catch {
      busy(false);
      setStatus("This browser cannot start the location worker.");
    }
  }
  useEffect(() => {
    if (!query.trim()) {
      show(shortcuts);
      return;
    }
    const timer = setTimeout(() => request({ query }), 135);
    return () => clearTimeout(timer);
  }, [query]);
  function open(i: number) {
    serial.current++;
    choose(i);
    search("");
    show(shortcuts);
    setPin(undefined);
    setStatus("");
    modal.current!.showModal();
    field.current!.focus();
  }
  function build(pair: Place[]) {
    if (distance(pair[0], pair[1]) < 0.001) {
      setStatus("Choose two different points at least one metre apart.");
      return;
    }
    busy(true);
    setStatus("Building network…");
    request({ pair });
  }
  function select(p: Place) {
    build(target === 0 ? [p, current[1]] : [current[0], p]);
  }
  const endpoint = (i: number) => (
    <button
      disabled={waiting}
      className="endpoint"
      title={describe(current[i]) + " · " + coords(current[i])}
      aria-label={(i ? "Destination" : "Source") + ": " + current[i].name}
      onClick={() => open(i)}
    >
      <i className={"ind " + (i ? "purple" : "")} />
      <span>
        <small>{i ? "Destination" : "Source"}</small>
        <b>
          {current[i].name === "Custom pin"
            ? coords(current[i])
            : current[i].name}
          {current[i].country && <em>, {current[i].country}</em>}
        </b>
      </span>
      <Search />
    </button>
  );
  return (
    <>
      <div className="setupTitle">
        <h2>
          <RouteIcon /> Route setup
        </h2>
        <label className="preset">
          Presets <ChevronDown />
          <select
            value=""
            aria-label="Route presets"
            disabled={waiting}
            onChange={(e) => {
              const key = e.target.value;
              setStatus("");
              if (key === "us") change({ ...classic });
              else if (key === "lax") change({ ...classic, to: 2 });
              else if (key === "0") change({ ...india });
              else if (key === "orbit") change({ ...initial });
              else if (key) build(presets[Number(key)].pair);
            }}
          >
            <option value="" disabled>
              Route presets
            </option>
            <option value="orbit">Panipat → Tokyo</option>
            {presets.map((p, i) => (
              <option key={i} value={i}>
                {p.pair.map((c) => c.name).join(" → ")}
              </option>
            ))}
            <option value="us">US classic · SFO → NYC</option>
            <option value="lax">US classic · SFO → LAX</option>
          </select>
        </label>
      </div>
      <div className="endpoints">
        {endpoint(0)}
        <button
          className="swap"
          disabled={waiting}
          aria-label="Swap endpoints"
          title="Swap endpoints"
          onClick={swap}
        >
          <ArrowUpDown />
        </button>
        {endpoint(1)}
      </div>
      {status && !modal.current?.open && <div role="status">{status}</div>}
      <dialog
        className="picker"
        ref={modal}
        onClose={() => {
          serial.current++;
          busy(false);
          search("");
          setStatus("");
        }}
        aria-label="Choose location"
      >
        <h2>
          <Globe2 />
          Choose {target ? "destination" : "source"}
          <button
            className="ml-auto"
            aria-label="Close location picker"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </h2>
        <div className="p-5">
          <div className="inputbox">
            <Search size={17} />
            <input
              type="search"
              autoComplete="off"
              ref={field}
              value={query}
              aria-label="Search worldwide"
              placeholder="City or coordinates, e.g. 29.39, 76.97"
              disabled={waiting}
              onChange={(e) => {
                serial.current++;
                setPin(undefined);
                show([]);
                setStatus(e.target.value.trim() ? "Searching…" : "");
                search(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results[0] && !waiting)
                  select(results[0]);
              }}
            />
          </div>
          {status && <p role="status">{status}</p>}
          {!query.trim() && (
            <>
              <div className="caption mt-4">
                Tap the map to drop a pin anywhere
              </div>
              <svg
                viewBox="0 0 720 360"
                className="earth"
                aria-label="World pin picker"
                onClick={(e) => {
                  const svg = e.currentTarget,
                    point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                      svg.getScreenCTM()!.inverse(),
                    );
                  if (
                    point.x >= 0 &&
                    point.x <= 720 &&
                    point.y >= 0 &&
                    point.y <= 360
                  )
                    setPin(
                      place(
                        "Custom pin",
                        "",
                        90 - point.y / 2,
                        point.x / 2 - 180,
                      ),
                    );
                }}
              >
                <path d={outline} fill="#355069" />
                {current.map((p, i) => (
                  <circle
                    key={i}
                    cx={360 + 2 * p.lon}
                    cy={180 - 2 * p.lat}
                    r={6}
                    fill={i === target ? "#54ebbd" : "#b7c6dc"}
                  />
                ))}
                {pin && (
                  <circle
                    cx={360 + 2 * pin.lon}
                    cy={180 - 2 * pin.lat}
                    r="8"
                    fill="#ff996d"
                    stroke="white"
                    strokeWidth="2"
                  />
                )}
              </svg>
              {pin && (
                <button
                  className="usepin"
                  disabled={waiting}
                  onClick={() => select(pin)}
                >
                  <LocateFixed />
                  Use pin · {coords(pin)}
                </button>
              )}
            </>
          )}
          <div className="caption mt-4">
            {query ? "Search results" : "Quick picks"}
          </div>
          <div className="options" key={query}>
            {results.map((p, i) => (
              <button key={i} disabled={waiting} onClick={() => select(p)}>
                <MapPin />
                <span>
                  {p.name}
                  <small>
                    {[p.region, p.country].filter(Boolean).join(", ")}
                  </small>
                </span>
                <code className="ml-auto">{coords(p)}</code>
              </button>
            ))}
          </div>
          <small className="caption block mt-3">
            Changing cities starts a fresh simulation. Coordinates stay on your
            device.
          </small>
        </div>
      </dialog>
    </>
  );
}
