import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";

// https://astro.build/config
export default defineConfig({
  integrations: [react(), tailwind()],
  server: { port: 4321 },
  vite: {
    server: {
      // WebContainers require cross-origin isolation (SharedArrayBuffer).
      // These headers are also emitted in production via Base.astro / hosting config.
      headers: {
        "Cross-Origin-Embedder-Policy": "require-corp",
        "Cross-Origin-Opener-Policy": "same-origin",
      },
    },
  },
});
