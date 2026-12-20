import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
// For portable builds keep all imagery and workers inside the single JS asset.
// Hosted builds load the location catalog and day texture only on demand.
export default defineConfig(({ mode }) => {
  const portable = mode === "portable";
  return {
    plugins: [tailwindcss()],
    resolve: {
      alias: portable
        ? [
            {
              find: /^\.\/places\.worker\.ts\?worker$/,
              replacement: "./places.worker.ts?worker&inline",
            },
          ]
        : [],
    },
    build: portable
      ? {
          outDir: "portable",
          assetsInlineLimit: Infinity,
          chunkSizeWarningLimit: 9500,
        }
      : {},
  };
});
