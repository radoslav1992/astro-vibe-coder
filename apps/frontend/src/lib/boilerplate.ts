/**
 * Base Astro project mounted into the WebContainer before AI files are layered
 * on top. This is the minimum that makes `npm install && npm run dev` boot an
 * Astro dev server. AI-generated files (pages/components/tailwind.config)
 * overwrite the placeholders here.
 */

import type { ProjectFiles } from "@avc/shared-types";

const PACKAGE_JSON = JSON.stringify(
  {
    name: "avc-preview",
    type: "module",
    version: "0.0.1",
    private: true,
    scripts: {
      dev: "astro dev",
      build: "astro build",
    },
    dependencies: {
      astro: "^4.16.0",
      "@astrojs/tailwind": "^5.1.2",
      tailwindcss: "^3.4.15",
    },
  },
  null,
  2,
);

const ASTRO_CONFIG = `import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";

export default defineConfig({
  integrations: [tailwind({ applyBaseStyles: true })],
  server: { host: true },
});
`;

const TAILWIND_CONFIG = `/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
`;

const PLACEHOLDER_INDEX = `---
---
<main class="grid min-h-screen place-items-center bg-white">
  <p class="font-mono text-sm text-gray-400">Waiting for your first prompt…</p>
</main>
`;

/** The unchanging scaffold. */
export const BASE_PROJECT: ProjectFiles = {
  "package.json": PACKAGE_JSON,
  "astro.config.mjs": ASTRO_CONFIG,
  "tailwind.config.mjs": TAILWIND_CONFIG,
  "src/pages/index.astro": PLACEHOLDER_INDEX,
};

/**
 * Convert a flat `ProjectFiles` map into the nested
 * `FileSystemTree` shape the WebContainer API expects to mount.
 */
export function toFileSystemTree(files: ProjectFiles): Record<string, unknown> {
  const tree: Record<string, unknown> = {};
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split("/");
    let node = tree;
    for (let i = 0; i < parts.length - 1; i++) {
      const dir = parts[i]!;
      node[dir] ??= { directory: {} };
      node = (node[dir] as { directory: Record<string, unknown> }).directory;
    }
    node[parts[parts.length - 1]!] = { file: { contents } };
  }
  return tree;
}
