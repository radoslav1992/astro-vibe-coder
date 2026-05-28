/**
 * Deployment pipeline: GitHub repo -> commit -> Cloudflare Pages.
 *
 *   POST /api/deploy        kick off a deployment, returns DeploymentStatus
 *   GET  /api/deploy/:id     poll the status of a deployment
 *
 * Each stage transition is persisted to D1 so the UI can poll progress and so a
 * deploy survives the worker instance that started it being recycled.
 */

import { Hono } from "hono";
import { createDb, deployments, projects } from "@avc/database";
import { eq } from "drizzle-orm";
import type { DeployRequest, DeploymentStage, DeploymentStatus } from "@avc/shared-types";
import { GitHubClient } from "../lib/github";
import { ensureDeployable } from "../lib/boilerplate";
import { connectPagesProject } from "../lib/cloudflare";
import type { AppBindings, Env } from "../types";

export const deployRoute = new Hono<AppBindings>();

/** Repo/site names must be lowercase, hyphenated, GitHub-safe. */
function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "site"
  );
}

function toStatus(row: typeof deployments.$inferSelect): DeploymentStatus {
  return {
    id: row.id,
    projectId: row.projectId,
    stage: row.stage,
    message: row.message,
    githubRepo: row.githubRepo,
    liveUrl: row.liveUrl,
    customDomain: row.customDomain,
    updatedAt: row.updatedAt,
  };
}

deployRoute.post("/", async (c) => {
  let body: DeployRequest;
  try {
    body = await c.req.json<DeployRequest>();
  } catch {
    return c.json({ ok: false, error: "Invalid JSON body." }, 400);
  }

  if (!body.projectId || !body.files || Object.keys(body.files).length === 0) {
    return c.json({ ok: false, error: "projectId and a non-empty files map are required." }, 400);
  }
  if (!c.env.GITHUB_TOKEN) {
    return c.json(
      { ok: false, error: "Server is missing GITHUB_TOKEN. Set it with `wrangler secret put GITHUB_TOKEN`." },
      500,
    );
  }

  const db = createDb(c.env.DB);
  const [row] = await db
    .insert(deployments)
    .values({ projectId: body.projectId, stage: "queued", message: "Deployment queued." })
    .returning();

  // Run the pipeline after the response flushes so the client gets an id to poll
  // immediately rather than blocking on a multi-second GitHub round-trip.
  c.executionCtx.waitUntil(runPipeline(c.env, row!.id, body));

  return c.json({ ok: true, data: toStatus(row!) });
});

deployRoute.get("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const row = await db.query.deployments.findFirst({
    where: eq(deployments.id, c.req.param("id")),
  });
  if (!row) return c.json({ ok: false, error: "Deployment not found." }, 404);
  return c.json({ ok: true, data: toStatus(row) });
});

/** The actual orchestration, persisting each stage as it advances. */
async function runPipeline(env: Env, deploymentId: string, body: DeployRequest): Promise<void> {
  const db = createDb(env.DB);
  const advance = (stage: DeploymentStage, message: string, extra: Partial<typeof deployments.$inferInsert> = {}) =>
    db
      .update(deployments)
      .set({ stage, message, updatedAt: new Date().toISOString(), ...extra })
      .where(eq(deployments.id, deploymentId));

  try {
    const gh = new GitHubClient(env.GITHUB_TOKEN, env.GITHUB_ORG);
    const repoName = `${slugify(body.siteName)}-${deploymentId.slice(0, 8)}`;

    await advance("creating_repo", `Creating repository ${env.GITHUB_ORG}/${repoName}…`);
    const { fullName, defaultBranch } = await gh.createRepo(repoName);

    await advance("committing_files", "Committing generated files…", { githubRepo: fullName });
    await gh.commitFiles(fullName, defaultBranch, ensureDeployable(body.files));

    await advance("building", "Building & deploying to Cloudflare Pages…");
    const liveUrl = await connectPagesProject(
      { apiToken: env.CF_API_TOKEN, accountId: env.CF_ACCOUNT_ID, pagesProject: env.CF_PAGES_PROJECT },
      fullName,
      defaultBranch,
    );

    await advance("deployed", "Your site is live!", { liveUrl });
    await db
      .update(projects)
      .set({ deploymentUrl: liveUrl, githubRepo: fullName, updatedAt: new Date().toISOString() })
      .where(eq(projects.id, body.projectId));
  } catch (err) {
    await advance("failed", `Deployment failed: ${(err as Error).message}`);
  }
}
