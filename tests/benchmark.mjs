import { compare } from "../src/experiment.ts";
import { cities } from "../src/engine.ts";
import { makeSearch, describe } from "../src/geography.ts";
import { buildNetwork } from "../src/buildNetwork.ts";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
const [a = "SFO", b = "NYC"] = process.argv.slice(2);
const [from, to] = [a, b].map((code) =>
  cities.findIndex((c) => c.id === code.toUpperCase()),
);
if (from >= 0 && to >= 0) {
  if (from === to) throw new Error("Choose distinct endpoints");
  console.log("US classic", a.toUpperCase() + " → " + b.toUpperCase());
  console.table(compare(from, to).rows.map(({ distribution, ...r }) => r));
} else {
  const { places, countries } = JSON.parse(
    gunzipSync(Buffer.from(readFileSync("src/places.txt", "utf8"), "base64")),
  );
  const lookup = makeSearch(places, countries);
  const endpoints = [a, b].map((query) => {
    const p = lookup(query)[0];
    if (!p) throw new Error("Unknown location: " + query);
    return p;
  });
  console.log(
    endpoints
      .map((p) => describe(p) + " (" + p.lat + ", " + p.lon + ")")
      .join(" → "),
  );
  const graph = buildNetwork(...endpoints, places, countries);
  console.table(compare(0, 1, graph).rows.map(({ distribution, ...r }) => r));
}
