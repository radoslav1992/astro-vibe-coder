import { defineConfig } from "drizzle-kit";

/**
 * Generates SQL migrations for Cloudflare D1.
 *
 * Run `pnpm --filter @avc/database generate` to produce migration files in
 * `./drizzle`, then apply them with:
 *   wrangler d1 migrations apply avc-db --remote
 */
export default defineConfig({
  dialect: "sqlite",
  driver: "d1-http",
  schema: "./src/schema.ts",
  out: "./drizzle",
});
