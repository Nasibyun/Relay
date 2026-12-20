import { wrap, type Network, type Place } from "./geography.ts";
export const rad = Math.PI / 180;
export type Viewport = { width: number; height: number };
export type Camera = {
  lat: number;
  lon: number;
  r: number;
  x: number;
  y: number;
};
export type Point = { x: number; y: number; z: number };
export function project(c: Camera, p: Pick<Place, "lat" | "lon">): Point {
  const a = p.lat * rad,
    b = (p.lon - c.lon) * rad,
    t = c.lat * rad;
  const z = Math.cos(a) * Math.cos(b);
  return {
    x: c.x + c.r * Math.cos(a) * Math.sin(b),
    y: c.y - c.r * (Math.cos(t) * Math.sin(a) - Math.sin(t) * z),
    z: Math.sin(t) * Math.sin(a) + Math.cos(t) * z,
  };
}
export function camera(
  net: Network,
  { width: w, height: h }: Viewport,
  zoom: number,
  dx: number,
  dy: number,
) {
  const a = net.cities[net.from],
    b = net.cities[net.to];
  const lon = wrap(a.lon + wrap(b.lon - a.lon) / 2);
  const lat = (a.lat + b.lat) / 2;
  const unit = { lat, lon, r: 1, x: 0, y: 0 };
  const one = project(unit, a),
    two = project(unit, b);
  const extent = Math.max(
    0.12,
    Math.abs(one.x - two.x),
    (Math.abs(one.y - two.y) * w) / h,
  );
  const radius = Math.max(
    Math.min(h * 0.53, w * 0.47),
    Math.min(w * 0.96, (w * 0.6) / extent),
  );
  const top = Math.min(h * 0.19, 100);
  const cy = Math.max(h * 0.5, radius + top);
  const tilt =
    Math.asin(Math.max(0, Math.min(0.75, (cy - h * 0.48) / radius))) / rad;
  const pitch = Math.max(-85, Math.min(85, lat - tilt));
  const shift = project({ ...unit, lat: pitch }, { ...a, lat, lon }).y;
  const r = radius * zoom;
  return {
    lon: wrap(lon - dx / r / rad),
    lat: Math.max(-89.99, Math.min(89.99, pitch + dy / r / rad)),
    x: w / 2,
    y:
      zoom >= 1
        ? cy - shift * (r - radius)
        : h / 2 +
          (cy - h / 2) *
            Math.max(0, (r - h * 0.46) / Math.max(1, radius - h * 0.46)),
    r,
  };
}
// A local standard parallel keeps east-west distances proportional near the route.
// Only the center and scale move. Terrain and routers share these transforms.
export function flatCamera(
  net: Network,
  { width: w, height: h }: Viewport,
  zoom: number,
  dx: number,
  dy: number,
) {
  const a = net.cities[net.from],
    b = net.cities[net.to];
  const lon = wrap(a.lon + wrap(b.lon - a.lon) / 2);
  const lat = (a.lat + b.lat) / 2;
  const ratio = Math.max(0.2, Math.cos(lat * rad));
  const east = Math.max(
    ...net.cities.map((p) => Math.abs(wrap(p.lon - lon))),
    1e-6,
  );
  const north = Math.max(...net.cities.map((p) => Math.abs(p.lat - lat)), 1e-6);
  const floor = Math.max(w / 360, (h * ratio) / 180);
  const fit = Math.max(
    floor,
    Math.min(
      (w * 0.43) / east,
      (Math.max(h * 0.28, h * 0.5 - 94) * ratio) / north,
    ),
  );
  const scale = Math.max(floor, fit * zoom);
  const x = w / 2 + dx,
    sy = scale / ratio;
  const limit = 90 - h / (2 * sy);
  const centerLat = Math.max(-limit, Math.min(limit, lat + dy / sy));
  return {
    lon: wrap(lon - (x - w / 2) / scale),
    lat: centerLat,
    x: w / 2,
    y: h / 2,
    r: scale,
    sy,
    minZoom: floor / fit,
  };
}
export type Flat = ReturnType<typeof flatCamera>;
export function onMap(cam: Flat, p: Pick<Place, "lat" | "lon">): Point {
  return {
    x: cam.x + wrap(p.lon - cam.lon) * cam.r,
    y: cam.y + (cam.lat - p.lat) * cam.sy,
    z: 1,
  };
}
// Use the same distance-indexed geodesic samples for linework and packet motion.
export function projectedTrack(samples: Point[], period: number) {
  let d = "";
  for (let i = 0; i < samples.length; i++) {
    const { x, y } = samples[i];
    const split = i === 0 || Math.abs(x - samples[i - 1].x) > period / 2;
    d += (split ? "M" : "L") + x.toFixed(2) + "," + y.toFixed(2);
  }
  return {
    d,
    at(t: number) {
      const n = samples.length - 1;
      const k = Math.min(n - 1, Math.floor(t * n)),
        u = t * n - k;
      const a = samples[k],
        b = samples[k + 1];
      if (Math.abs(a.x - b.x) > period / 2)
        return u < 0.5 ? [a.x, a.y] : [b.x, b.y];
      return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
    },
  };
}
