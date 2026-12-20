import { memo, useEffect, useRef } from "react";
import night from "./night.jpg";
import terrain from "./terrain.jpg";
import { rad, type Camera } from "./camera.ts";
type Texture = { data: Uint8ClampedArray; w: number; h: number };
const urls = import.meta.glob<string>("./tiles/*.jpg", {
  query: "?url",
  import: "default",
  eager: true,
});
const textures = new Map<string, Promise<Texture>>();
function texture(url: string) {
  if (!textures.has(url))
    textures.set(
      url,
      (async () => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const backing = document.createElement("canvas");
        const w = (backing.width = image.width),
          h = (backing.height = image.height);
        const ctx = backing.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return { data: ctx.getImageData(0, 0, w, h).data, w, h };
      })(),
    );
  const result = textures.get(url)!;
  textures.delete(url);
  textures.set(url, result);
  while (textures.size > 14) textures.delete(textures.keys().next().value!);
  return result;
}
// Inverse orthographic projection. Only camera changes redraw the surface.
// Interactive movement uses a smaller raster until the pointer settles.
function raster(
  canvas: HTMLCanvasElement,
  cam: Camera,
  width: number,
  height: number,
  day: boolean,
  tex: Texture,
  detail: number,
  tiles: Map<number, Texture>,
  requested: Set<number>,
) {
  const ctx = canvas.getContext("2d")!;
  const W = Math.ceil(width * detail),
    H = Math.ceil(height * detail);
  const frame = ctx.createImageData(W, H),
    buffer = frame.data;
  const columns = day ? 8 : 12,
    rows = columns / 2;
  const r = cam.r * detail;
  const sin = Math.sin(cam.lat * rad),
    cos = Math.cos(cam.lat * rad);
  const origin = (cam.lon + 180) / 360;
  for (let j = 0, index = 0; j < H; j++) {
    const y = (cam.y * detail - j - 0.5) / r;
    for (let i = 0; i < W; i++, index += 4) {
      const x = (i + 0.5 - cam.x * detail) / r;
      const d = 1 - y * y - x * x;
      if (d < 0) {
        const gap = (-d * r) / detail / 2;
        if (gap > 180) continue;
        const intensity =
          Math.exp(-gap / 39) * 0.45 + Math.exp(-gap / 6) * 0.58;
        buffer[index] = 35 + 135 * Math.exp(-gap / 2);
        buffer[index + 1] = 95 + 145 * Math.exp(-gap / 5);
        buffer[index + 2] = 255;
        buffer[index + 3] = intensity * 248;
        continue;
      }
      const z = Math.sqrt(d);
      const phi = Math.asin(Math.max(-1, Math.min(1, y * cos + z * sin)));
      const lambda = Math.atan2(x, z * cos - y * sin);
      const tx = ((origin + lambda / (2 * Math.PI) + 1) % 1) * columns;
      const ty = Math.max(
        0,
        Math.min(rows - 1e-9, (0.5 - phi / Math.PI) * rows),
      );
      const col = Math.floor(tx),
        row = Math.floor(ty);
      const key = row * columns + col;
      const tile = tiles.get(key);
      if ((i & 15) === 0 && (j & 15) === 0) requested.add(key);
      const { w, h, data } = tile ?? tex;
      const u = tile
        ? Math.max(0, Math.min(w - 1.001, (tx - col) * w - 0.5))
        : ((tx / columns) * w - 0.5 + w) % w;
      const v = Math.max(
        0,
        Math.min(h - 1.001, (tile ? ty - row : ty / rows) * h - 0.5),
      );
      const a = Math.floor(u),
        b = Math.floor(v),
        p = (b * w + a) * 4,
        q = a === w - 1 ? p - (w - 1) * 4 : p + 4;
      const fx = u - a,
        fy = v - b,
        near = (1 - fx) * (1 - fy),
        far = fx * (1 - fy),
        low = (1 - fx) * fy,
        high = fx * fy,
        step = w * 4;
      const red =
        data[p] * near +
        data[q] * far +
        data[p + step] * low +
        data[q + step] * high;
      const green =
        data[p + 1] * near +
        data[q + 1] * far +
        data[p + step + 1] * low +
        data[q + step + 1] * high;
      const blue =
        data[p + 2] * near +
        data[q + 2] * far +
        data[p + step + 2] * low +
        data[q + step + 2] * high;
      const haze = (1 - z) ** 3,
        rim = Math.exp((-d * cam.r) / 11);
      if (day) {
        const light = Math.min(1.3, 0.85 + 0.37 * y + 0.18 * z - 0.25 * x);
        buffer[index] = 9 + red * light * 0.91 + 55 * haze + 99 * rim;
        buffer[index + 1] = 37 + green * light * 0.94 + 102 * haze + 119 * rim;
        buffer[index + 2] = 75 + blue * light * 0.89 + 163 * haze + 92 * rim;
      } else {
        const light = Math.max(0, red - blue * 0.68 - 3);
        const ocean = Math.max(0, blue - 13),
          glow = Math.min(1, ocean / 25);
        const fn = 0.7 + 0.28 * y + 0.16 * z - 0.1 * x;
        buffer[index] =
          3 + ocean * 0.46 * fn + light * 2.45 + 19 * haze + 112 * rim;
        buffer[index + 1] =
          10 +
          ocean * 0.92 * fn +
          glow * 6 +
          light * 1.62 +
          80 * haze +
          158 * rim;
        buffer[index + 2] =
          25 +
          ocean * 1.54 * fn +
          glow * 10 +
          light * 0.58 +
          208 * haze +
          140 * rim;
      }
      buffer[index + 3] = 255;
    }
  }
  canvas.width = W;
  canvas.height = H;
  ctx.putImageData(frame, 0, 0);
}
export const Planet = memo(function Planet({
  cam,
  width,
  height,
  day,
  drag,
  onFail,
}: {
  cam: Camera;
  width: number;
  height: number;
  day: boolean;
  drag: boolean;
  onFail: () => void;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  // Decode only the visible high-resolution cells once the camera settles.
  // A stale request can populate the cache but cannot repaint an older view.
  const current = useRef<{ day: boolean; tiles: Map<number, Texture> }>({
    day: false,
    tiles: new Map(),
  });
  useEffect(() => {
    let alive = true,
      timer = 0;
    const id = requestAnimationFrame(async () => {
      try {
        const base = await texture(day ? terrain : night);
        if (!alive || !surface.current) return;
        if (day !== current.current.day)
          current.current = { day, tiles: new Map() };
        const available = current.current.tiles;
        const detail = drag
          ? 0.61
          : Math.min(
              2.25,
              Math.max(1.25, window.devicePixelRatio),
              Math.sqrt(3700000 / (width * height)),
            );
        const requested = new Set<number>();
        const paint = (cells: Map<number, Texture>) =>
          raster(
            surface.current!,
            cam,
            width,
            height,
            day,
            base,
            detail,
            cells,
            requested,
          );
        const enhance = cam.r > (day ? 770 : 810);
        paint(enhance ? available : new Map());
        if (
          drag ||
          !enhance ||
          !requested.size ||
          [...requested].every((key) => available.has(key))
        )
          return;
        timer = window.setTimeout(async () => {
          const next = new Map<number, Texture>();
          const keys = [...requested].filter((key) => !available.has(key));
          if (requested.size > 18) return;
          const fetchNext = async () => {
            while (keys.length && alive) {
              const n = keys.pop()!;
              try {
                const cell = await texture(
                  urls["./tiles/" + (day ? "day" : "night") + "-" + n + ".jpg"],
                );
                next.set(n, cell);
              } catch {
                /* Keep the base imagery if loading a tile fails. */
              }
            }
          };
          await Promise.all(Array.from({ length: 3 }, fetchNext));
          if (alive && surface.current) {
            const merged = new Map([...available, ...next]);
            if (merged.size > 18)
              for (const key of available.keys()) {
                if (merged.size <= 18) break;
                if (!requested.has(key)) merged.delete(key);
              }
            current.current.tiles = merged;
            paint(merged);
          }
        }, 135);
      } catch {
        if (alive) onFail();
      }
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
      clearTimeout(timer);
    };
  }, [cam, width, height, day, drag, onFail]);
  return <canvas className="surface" ref={surface} aria-hidden="true" />;
});
export const Stars = memo(function Stars() {
  const sky = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = sky.current!,
      ctx = canvas.getContext("2d")!;
    let seed = 2435;
    const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
    for (let i = 0; i < 2600; i++) {
      const x = rand() * 1920,
        y = rand() * 960,
        s = rand() ** 7 * 1.45 + 0.24;
      ctx.fillStyle = "rgba(184,209,255," + (0.12 + rand() * 0.73) + ")";
      if (s > 1.45) {
        ctx.shadowBlur = 7;
        ctx.shadowColor = "#749dff";
      }
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }, []);
  return (
    <canvas
      aria-hidden="true"
      className="stars"
      ref={sky}
      width="1920"
      height="960"
    />
  );
});
