import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildNetwork } from "../src/buildNetwork.ts";
import { india, presets } from "../src/geography.ts";
const { places, countries } = JSON.parse(
  gunzipSync(Buffer.from(readFileSync("src/places.txt", "utf8"), "base64")),
);
const graph = buildNetwork(...india, places, countries);
writeFileSync("src/india.json", JSON.stringify(graph));
writeFileSync(
  "src/orbit.json",
  JSON.stringify(buildNetwork(india[0], presets[2].pair[0], places, countries)),
);
