/**
 * Cloudflare Worker runtime bindings.
 *
 * `vars` and `[[d1_databases]]` from wrangler.toml plus secrets set via
 * `wrangler secret put` are all surfaced on the `Env` object. Keep this in sync
 * with wrangler.toml.
 */
export interface Env {
  /** D1 database binding. */
  DB: D1Database;

  /* --- vars (wrangler.toml [vars]) --- */
  ENVIRONMENT: string;
  GITHUB_ORG: string;
  CF_PAGES_PROJECT: string;
  ALLOWED_ORIGINS: string;

  /** Optional Gemini model id override (defaults to gemini-3.5-flash). */
  GEMINI_MODEL?: string;

  /* --- secrets (wrangler secret put ...) --- */
  /** Google Gemini API key. */
  GEMINI_API_KEY: string;
  /** GitHub token with `repo` scope for the deploy org. */
  GITHUB_TOKEN: string;
  /** Cloudflare API token with Pages + SSL-for-SaaS permissions. */
  CF_API_TOKEN?: string;
  /** Cloudflare account id (for Pages / custom-domain API calls). */
  CF_ACCOUNT_ID?: string;
}

/** Hono generic so `c.env` and `c.var` are fully typed across the app. */
export type AppBindings = {
  Bindings: Env;
  Variables: {
    /** Resolved user id for the request (stubbed auth for now). */
    userId: string;
  };
};
