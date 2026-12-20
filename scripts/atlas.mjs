// Store compressed TopoJSON once. No route-specific geometry or clipped screenshots.
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { places } = JSON.parse(
  gunzipSync(Buffer.from(readFileSync("src/places.txt", "utf8"), "base64")),
);
const labels = places
  .slice(0, 24000)
  .map(([name, , , lat, lon]) => [name, lat, lon]);
const world = require("world-atlas/countries-10m.json");
writeFileSync(
  "src/world.bin",
  gzipSync(JSON.stringify({ world, labels }), { level: 9 }),
);
