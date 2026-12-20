// Regenerate static assets locally from the pinned npm datasets.
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const regions = new Map(
  require("cities.json/admin1").map((a) => [a.code, a.name]),
);
const key = (lat, lon) => Math.round(lat * 100) + ":" + Math.round(lon * 100);
const pop = new Map(),
  byName = new Map();
for (const c of require("all-the-cities")) {
  const [x, y] = c.loc.coordinates;
  pop.set(key(y, x), c.population);
  const id = c.country + c.name;
  if (c.population > (byName.get(id)?.population || 0))
    byName.set(id, { x, y, population: c.population });
}
const names = new Intl.DisplayNames("en", { type: "region" });
const places = require("cities.json").map((c) => [
  c.name,
  c.country,
  regions.get(c.country + "." + c.admin1) || "",
  +c.lat,
  +c.lng,
]);
const score = ([n, c, r, lat, lon]) => {
  const match = byName.get(c + n);
  return Math.max(
    pop.get(key(lat, lon)) || 0,
    match && Math.hypot(lat - match.y, lon - match.x) < 0.5
      ? match.population
      : 0,
  );
};
places.sort((a, b) => score(b) - score(a));
const countries = Object.fromEntries(
  [...new Set(places.map((p) => p[1]))].map((code) => [code, names.of(code)]),
);
writeFileSync(
  "src/places.txt",
  gzipSync(JSON.stringify({ places, countries }), { level: 9 }).toString(
    "base64",
  ),
);
console.log(
  places.length,
  places.filter((p) => p[1] === "IN").length,
  Object.keys(countries).length,
);
import { feature } from "topojson-client";
import { geoPath, geoEquirectangular } from "d3-geo";
const earth = require("world-atlas/land-110m.json");
const outline = geoPath(
  geoEquirectangular()
    .translate([360, 180])
    .scale(360 / Math.PI),
).digits(1);
writeFileSync(
  "src/outline.json",
  JSON.stringify(outline(feature(earth, earth.objects.land))),
);
