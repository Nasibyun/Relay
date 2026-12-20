import geo from "geographiclib-geodesic";
export type Place = {
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
};
export type Router = Place & { id: string; xy: number[] };
export type Network = {
  cities: Router[];
  links: number[][];
  from: number;
  to: number;
  classic: boolean;
};
export type Row = [string, string, string, number, number];
export const place = (
  name: string,
  country: string,
  lat: number,
  lon: number,
  region = "",
): Place => ({ name, country, lat, lon, region });
export const india = [
  place("Panipat", "India", 29.38747, 76.96825, "Haryana"),
  place("Bengaluru", "India", 12.97194, 77.59369, "Karnataka"),
];
export const presets = [
  { title: "India", pair: india },
  {
    title: "International",
    pair: [
      place("Mumbai", "India", 19.07283, 72.88261),
      place("London", "United Kingdom", 51.50853, -0.12574),
    ],
  },
  {
    title: "Pacific",
    pair: [
      place("Tokyo", "Japan", 35.6895, 139.69171),
      place("San Francisco", "United States", 37.77493, -122.41942),
    ],
  },
];
export const kurukshetra = place(
  "Kurukshetra",
  "India",
  29.97323,
  76.83214,
  "Haryana",
);
presets.push({
  title: "India · North to south",
  pair: [
    kurukshetra,
    place("Puducherry", "India", 11.93381, 79.82979, "Puducherry"),
  ],
});
export const shortcuts = [
  ...india,
  kurukshetra,
  place("New Delhi", "India", 28.62137, 77.2148, "Delhi"),
  presets[1].pair[0],
  place("Hyderabad", "India", 17.38405, 78.45636),
  presets[1].pair[1],
  presets[2].pair[0],
  place("New York City", "United States", 40.71427, -74.00597),
];
export const wrap = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180;
// WGS84 inverse geodesic, including polar and nearly antipodal endpoints.
type Position = Pick<Place, "lat" | "lon">;
export const distance = (a: Position, b: Position) =>
  geo.Geodesic.WGS84.Inverse(a.lat, a.lon, b.lat, b.lon).s12! / 1000;
export function track(a: Position, b: Position) {
  const ellipsoid = geo.Geodesic.WGS84;
  const line = ellipsoid.InverseLine(a.lat, a.lon, b.lat, b.lon);
  const length = distance(a, b) * 1000;
  const count = Math.max(8, Math.ceil(length / 90000));
  return Array.from({ length: count + 1 }, (_, i) => {
    if (i === 0) return a;
    if (i === count) return b;
    const p = line.Position((length * i) / count);
    return { lat: p.lat2!, lon: p.lon2! };
  });
}
export const formatKm = (km: number) =>
  km.toLocaleString("en-US", {
    maximumFractionDigits: km < 1 ? 3 : km < 100 ? 2 : 1,
  }) + " km";
export const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[.,'’\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export function coordinates(value: string) {
  const match = value.match(
    /^\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*[,;]\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*$/,
  );
  if (!match || Math.abs(+match[1]) > 90 || Math.abs(+match[2]) > 180) return;
  return place("Custom pin", "", +match[1], +match[2]);
}
export const describe = (p: Place) =>
  [p.name, p.region, p.country].filter(Boolean).join(", ");
export const coords = (p: Place) => p.lat.toFixed(5) + ", " + p.lon.toFixed(5);
export function makeSearch(places: Row[], countries: Record<string, string>) {
  const names = places.map((p) => normalize(p[0]));
  const aliases: Record<string, string> = {
    pondicherry: "puducherry",
    bangalore: "bengaluru",
    gurgaon: "gurugram",
    bombay: "mumbai",
    calcutta: "kolkata",
    madras: "chennai",
    kurukshetra: "thanesar",
    benares: "varanasi",
    nyc: "new york city",
    sfo: "san francisco",
    lax: "los angeles",
    del: "delhi",
    blr: "bengaluru",
    bengaluru: "bengaluru",
    cochin: "kochi",
    allahabad: "prayagraj",
  };
  return (input: string) => {
    const point = coordinates(input);
    if (point) return [point];
    if (/^[0-9+.,;\s-]+$/.test(input)) return [];
    const query = normalize(input);
    if (!query) return shortcuts;
    const words = query.split(" ");
    words[0] = Object.hasOwn(aliases, words[0]) ? aliases[words[0]] : words[0];
    const q = words.join(" ");
    const exact: Place[] = [],
      prefix: Place[] = [],
      starts: Place[] = [],
      partial: Place[] = [];
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      if (!name.includes(words[0])) continue;
      const [original, code, region, lat, lon] = places[i];
      if (!name.startsWith(q) && words.length > 1) {
        const text = normalize(
          name + " " + region + " " + countries[code] + " " + code,
        );
        if (!words.every((w) => text.includes(w))) continue;
      }
      const target =
        name === q
          ? exact
          : name.startsWith(q)
            ? prefix
            : name.startsWith(words[0])
              ? starts
              : partial;
      if (target.length < 12)
        target.push(
          place(
            original === "Thānesar" && code === "IN"
              ? "Kurukshetra (Thanesar)"
              : original,
            countries[code],
            lat,
            lon,
            region,
          ),
        );
      if (exact.length === 12) break;
    }
    return [...exact, ...prefix, ...starts, ...partial].slice(0, 12);
  };
}
// Kruskal establishes reachability. For each bridge, add the shortest unused crossing edge.
export function resilientLinks(cities: Router[]) {
  const n = cities.length;
  const candidates: number[][] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const km = distance(cities[a], cities[b]);
      candidates.push([a, b, Math.max(1, Math.round(1 + km / 155)), km]);
    }
  candidates.sort((a, b) => a[3] - b[3]);
  const selected = new Set<number[]>();
  function component(start: number, skip?: number[]) {
    const seen = new Set([start]);
    for (const u of seen)
      for (const e of selected) {
        if (e === skip) continue;
        if (e[0] === u) seen.add(e[1]);
        else if (e[1] === u) seen.add(e[0]);
      }
    return seen;
  }
  for (const e of candidates) if (!component(e[0]).has(e[1])) selected.add(e);
  for (const e of [...selected]) {
    const side = component(e[0], e);
    if (!side.has(e[1])) {
      const backup = candidates.find(
        (t) => !selected.has(t) && side.has(t[0]) !== side.has(t[1]),
      );
      if (backup) selected.add(backup);
    }
  }
  for (const e of candidates) {
    if (selected.size >= n * 2 - 1) break;
    selected.add(e);
  }
  return Array.from(selected, (e) => e.slice(0, 3));
}
