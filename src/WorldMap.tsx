import { memo, useEffect, useRef, useState } from "react";
import { feature } from "topojson-client";
import outline from "./outline.json";
import worldUrl from "./world.bin?url";
import { onMap, type Flat, type Point } from "./camera.ts";
import { distance, formatKm, type Router } from "./geography.ts";
import type { Topology, GeometryCollection } from "topojson-specification";

type Label = [string, number, number];
type Atlas = {
  world: Topology<{ countries: GeometryCollection }>;
  labels: Label[];
};
function ring(points: number[][]) {
  let west = 180,
    east = -180,
    north = -90,
    south = 90;
  for (const [x, y] of points) {
    west = Math.min(x, west);
    east = Math.max(x, east);
    north = Math.max(y, north);
    south = Math.min(y, south);
  }
  return { west, east, north, south, points };
}
async function loadAtlas() {
  const res = await fetch(worldUrl);
  if (!res.ok || !res.body) throw new Error("Missing atlas");
  const { world, labels }: Atlas = await new Response(
    res.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  const polygons = feature(world, world.objects.countries).features.flatMap(
    (f) => {
      const g = f.geometry;
      if (g.type === "Polygon") return [g.coordinates];
      if (g.type === "MultiPolygon") return g.coordinates;
      return [];
    },
  );
  return { labels, shapes: polygons.map((poly) => poly.map(ring)) };
}
let pending: ReturnType<typeof loadAtlas> | undefined;
type Data = Awaited<ReturnType<typeof loadAtlas>>;
function paint(
  canvas: HTMLCanvasElement,
  cam: Flat,
  data: Data | undefined,
  routers: Router[],
  tags: boolean,
  drag: boolean,
) {
  const { x, y, lon, lat, r, sy } = cam,
    w = x * 2,
    h = y * 2;
  const dpr = Math.min(drag ? 1 : 2, devicePixelRatio);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#08162d";
  ctx.fillRect(0, 0, w, h);
  const gradient = ctx.createLinearGradient(0, 0, w * 0.5, h);
  gradient.addColorStop(0, "#182f50");
  gradient.addColorStop(1, "#102441");
  ctx.fillStyle = gradient;
  ctx.strokeStyle = "#416288";
  ctx.lineWidth = 0.85;
  const left = lon - x / r,
    right = lon + x / r,
    top = lat + y / sy,
    bottom = lat - y / sy;
  // Mirror a neighboring longitude interval across the antimeridian if necessary.
  for (const shift of [-360, 0, 360]) {
    if (shift + 180 < left || shift - 180 > right) continue;
    const ox = x + (shift - lon) * r,
      oy = y + lat * sy;
    if (!data) {
      ctx.save();
      ctx.translate(ox - 180 * r, oy - 90 * sy);
      ctx.scale(r / 2, sy / 2);
      ctx.fill(new Path2D(outline));
      ctx.restore();
      continue;
    }
    const tolerance = drag ? 2.4 : 0.45;
    for (const poly of data.shapes) {
      const b = poly[0];
      if (
        b.north < bottom ||
        b.south > top ||
        b.west + shift > right ||
        b.east + shift < left ||
        (b.east - b.west) * r < 0.45
      )
        continue;
      ctx.beginPath();
      for (const { points } of poly) {
        let lastX = Infinity,
          lastY = Infinity;
        for (let i = 0; i < points.length; i++) {
          const X = ox + points[i][0] * r,
            Y = oy - points[i][1] * sy;
          if (!i) ctx.moveTo(X, Y);
          else if (Math.abs(X - lastX) + Math.abs(Y - lastY) < tolerance)
            continue;
          else ctx.lineTo(X, Y);
          lastX = X;
          lastY = Y;
        }
        ctx.closePath();
      }
      ctx.fill("evenodd");
      ctx.stroke();
    }
  }
  const pitch = 10 ** Math.ceil(Math.log10(86 / r));
  const step =
    pitch * r > 430 ? pitch / 5 : pitch * r > 215 ? pitch / 2 : pitch;
  ctx.strokeStyle = "#88bfff19";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let l = Math.ceil(left / step) * step; l < right; l += step) {
    const X = x + (l - lon) * r;
    ctx.moveTo(X, 0);
    ctx.lineTo(X, h);
  }
  for (let l = Math.ceil(bottom / step) * step; l < top; l += step) {
    const Y = y + (lat - l) * sy;
    ctx.moveTo(0, Y);
    ctx.lineTo(w, Y);
  }
  ctx.stroke();
  if (!data || !tags) return;
  // Population-ordered geographic labels, with room around simulated routers.
  const taken: Point[] = routers.map((p) => onMap(cam, p));
  ctx.font = "500 12px Inter,system-ui";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#07152cc9";
  ctx.fillStyle = "#9db5d5";
  ctx.textAlign = "center";
  const max = routers.length + Math.floor((w * h) / 28500);
  for (const [name, lat, lon] of data.labels) {
    const pt = onMap(cam, { lat, lon }),
      { x: X, y: Y } = pt;
    if (X < 55 || X > w - 55 || Y < 90 || Y > h - 48 || name.length > 18)
      continue;
    if ((X < 142 && Y > h - 160) || (X > w - 150 && Y > h - 100)) continue;
    if (taken.some((p) => Math.abs(p.x - X) < 123 && Math.abs(p.y - Y) < 70))
      continue;
    ctx.beginPath();
    ctx.arc(X, Y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeText(name, X, Y + 16);
    ctx.fillText(name, X, Y + 16);
    taken.push(pt);
    if (taken.length >= max) break;
  }
}
export const WorldMap = memo(function WorldMap({
  cam,
  routers,
  tags,
  drag,
}: {
  cam: Flat;
  routers: Router[];
  tags: boolean;
  drag: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, set] = useState<Data>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    pending ??= loadAtlas();
    pending
      .then((atlas) => {
        if (active) set(atlas);
      })
      .catch(() => {
        pending = undefined;
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      paint(ref.current!, cam, data, routers, tags, drag),
    );
    return () => cancelAnimationFrame(frame);
  }, [cam, data, routers, tags, drag]);
  const scale = Math.max(
    1e-12,
    distance(cam, { lat: cam.lat, lon: cam.lon + 1 / cam.r }),
  );
  const unit = 10 ** Math.floor(Math.log10(scale * 100));
  const km =
    [5, 2, 1].map((n) => unit * n).find((value) => value <= scale * 100) ??
    unit;
  return (
    <>
      <canvas className="surface" ref={ref} aria-hidden="true" />
      <div
        className="mapScale"
        title="Approximate horizontal scale at map center"
      >
        {failed ? "Coarse outline · " : null}
        {km < 1 ? Number((km * 1000).toPrecision(3)) + " m" : formatKm(km)}
        <i style={{ width: km / scale }} />
      </div>
    </>
  );
});
