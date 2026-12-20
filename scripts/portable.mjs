// Fold Vite's hashed assets into one HTML file for offline demos.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { strict as assert } from "node:assert";
const file = (path) => readFileSync("portable" + path);
const data = (path, type) =>
  "data:" + type + ";base64," + file(path).toString("base64");
const icon = data("/relay.svg", "image/svg+xml");
const html = file("/index.html")
  .toString()
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, path) => {
    const css = file(path)
      .toString()
      .replace(
        /url\((\/assets\/[^)]+)\)/g,
        (_, url) => "url(" + data(url, "font/" + url.split(".").pop()) + ")",
      );
    return "<style>" + css + "</style>";
  })
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, path) => {
      const js = file(path)
        .toString()
        .replaceAll("/relay.svg", icon)
        .replace(/<\/script/gi, "<\\/script");
      return '<script type="module">' + js + "</script>";
    },
  )
  .replace("/relay.svg", icon)
  .replace(
    "</body>",
    () =>
      '<template id="licenses">' +
      file("/notices.txt")
        .toString()
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;") +
      "</template></body>",
  );
assert.ok(
  html.includes("<style>") &&
    html.includes('<script type="module">') &&
    !html.includes("/assets/"),
  "Unexpected asset references",
);
mkdirSync("offline", { recursive: true });
writeFileSync("offline/Relay.html", html);
