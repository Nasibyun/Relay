import raw from "./places.txt?raw";
import { buildNetwork } from "./buildNetwork.ts";
import { makeSearch, type Row, type Place } from "./geography.ts";
async function initialize() {
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const {
    places,
    countries,
  }: { places: Row[]; countries: Record<string, string> } = await new Response(
    stream,
  ).json();
  const search = makeSearch(places, countries);
  return { places, countries, search };
}
const ready = initialize();
onmessage = async ({
  data,
}: {
  data: { query?: string; pair?: Place[]; id: number };
}) => {
  try {
    const { places, countries, search } = await ready;
    if (data.pair)
      postMessage({
        id: data.id,
        network: buildNetwork(data.pair[0], data.pair[1], places, countries),
      });
    else postMessage({ id: data.id, results: search(data.query || "") });
  } catch (error) {
    postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : "Map data unavailable",
    });
  }
};
