import {
  distance,
  wrap,
  normalize,
  resilientLinks,
  type Network,
  type Row,
  type Router,
  type Place,
} from "./geography.ts";
export function buildNetwork(
  start: Place,
  end: Place,
  places: Row[],
  countries: Record<string, string>,
): Network {
  if (distance(start, end) < 0.001)
    throw new Error("Choose endpoints at least one metre apart.");
  const dx = wrap(end.lon - start.lon),
    dy = end.lat - start.lat;
  const lon = wrap(start.lon + dx / 2),
    lat = start.lat + dy / 2;
  // Keep nearby pins visible and center trans-Pacific links across the date line.
  const scale = Math.min(630 / Math.abs(dx), 320 / Math.abs(dy), 30000000);
  const cx = 450,
    cy = 250;
  const cities: Router[] = [];
  const project = (p: Place) => [
    cx + wrap(p.lon - lon) * scale,
    cy - (p.lat - lat) * scale,
  ];
  function add(p: Place, xy = project(p)) {
    const base =
      normalize(p.name)
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 3)
        .toUpperCase() || "LOC";
    let id = base,
      k = 2;
    while (cities.some((c) => c.id === id)) id = base.slice(0, 2) + k++;
    cities.push({ ...p, id, xy });
  }
  add(start);
  add(end);
  // Regional hubs are chosen in population-priority order with a spacing constraint.
  const free = ([x, y]: number[], gap: number) =>
    x >= 60 &&
    x <= 840 &&
    y >= 55 &&
    y <= 442 &&
    cities.every((c) => Math.hypot(c.xy[0] - x, c.xy[1] - y) > gap);
  const domestic = start.country && start.country === end.country;
  for (const gap of domestic ? [106, 135, 100, 80] : [139, 105, 80]) {
    for (let i = 0; i < places.length && cities.length < 15; i++) {
      const [name, code, region, y, x] = places[i];
      if (
        Math.abs(y - lat) * scale > 200 ||
        (gap === 106 && countries[code] !== start.country)
      )
        continue;
      const p = { name, country: countries[code], region, lat: y, lon: x };
      const xy = project(p);
      if (free(xy, gap)) add(p, xy);
    }
    if (cities.length >= 12) break;
  }
  // Very short routes or open water may have no local cities. Add explicitly virtual relays.
  for (const [x, y] of [
    [360, 160],
    [540, 340],
    [300, 320],
    [600, 180],
    [450, 250],
    [180, 180],
    [720, 320],
    [450, 110],
    [450, 390],
    [180, 350],
    [720, 150],
    [290, 250],
    [610, 250],
  ]) {
    if (cities.length >= 9) break;
    const latitude = lat + (cy - y) / scale;
    if (free([x, y], 82) && Math.abs(latitude) <= 90) {
      add(
        {
          name: "Relay " + (cities.length - 1),
          region: "Virtual",
          country: "",
          lon: wrap(lon + (x - cx) / scale),
          lat: latitude,
        },
        [x, y],
      );
    }
  }
  return {
    cities,
    links: resilientLinks(cities),
    from: 0,
    to: 1,
    classic: false,
  };
}
