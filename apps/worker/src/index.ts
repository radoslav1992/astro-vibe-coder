/**
 * Astro Vibe Coder — edge API.
 *
 * A Hono app on Cloudflare Workers that orchestrates AI generation, project
 * persistence (D1), and the GitHub -> Cloudflare Pages deploy pipeline.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { generateRoute } from "./routes/generate";
import { deployRoute } from "./routes/deploy";
import { projectsRoute } from "./routes/projects";
import type { AppBindings } from "./types";

const app = new Hono<AppBindings>();

app.use("*", logger());

// CORS scoped to the configured frontend origins.
app.use("/api/*", async (c, next) => {
  const allowed = (c.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : allowed[0] ?? null),
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["content-type", "authorization"],
    credentials: true,
  })(c, next);
});

// --- Auth (stub) -----------------------------------------------------------
// Real auth (GitHub OAuth / session cookies) slots in here. For now we resolve
// a stable demo user so the rest of the pipeline is exercisable end-to-end.
app.use("/api/*", async (c, next) => {
  c.set("userId", c.req.header("x-user-id") ?? "demo-user");
  await next();
});

app.get("/", (c) => c.json({ name: "astro-vibe-coder", status: "ok" }));
app.get("/api/health", (c) =>
  c.json({
    ok: true,
    environment: c.env.ENVIRONMENT,
    geminiConfigured: Boolean(c.env.GEMINI_API_KEY),
    githubConfigured: Boolean(c.env.GITHUB_TOKEN),
  }),
);

app.route("/api/generate", generateRoute);
app.route("/api/deploy", deployRoute);
app.route("/api/projects", projectsRoute);

app.notFound((c) => c.json({ ok: false, error: "Not found." }, 404));
app.onError((err, c) => {
  console.error("Unhandled error:", err);
  return c.json({ ok: false, error: "Internal server error." }, 500);
});

export default app;
