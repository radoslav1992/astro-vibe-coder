/**
 * Project CRUD backed by D1 via Drizzle.
 *
 *   GET    /api/projects        list the current user's projects
 *   POST   /api/projects        create a project
 *   GET    /api/projects/:id    fetch one (incl. its stored file set)
 *   PUT    /api/projects/:id    save files / prompt
 *   DELETE /api/projects/:id    remove a project
 */

import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import { createDb, projects } from "@avc/database";
import type { Project, ProjectFiles } from "@avc/shared-types";
import type { AppBindings } from "../types";

export const projectsRoute = new Hono<AppBindings>();

function toProject(row: typeof projects.$inferSelect): Project {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    lastPrompt: row.lastPrompt,
    deploymentUrl: row.deploymentUrl,
    githubRepo: row.githubRepo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

projectsRoute.get("/", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, c.var.userId))
    .orderBy(desc(projects.updatedAt));
  return c.json({ ok: true, data: rows.map(toProject) });
});

projectsRoute.post("/", async (c) => {
  const body = await c.req
    .json<{ name?: string; prompt?: string }>()
    .catch(() => ({}) as { name?: string; prompt?: string });
  const db = createDb(c.env.DB);
  const [row] = await db
    .insert(projects)
    .values({
      userId: c.var.userId,
      name: body.name?.trim() || "Untitled site",
      lastPrompt: body.prompt ?? null,
    })
    .returning();
  return c.json({ ok: true, data: toProject(row!) }, 201);
});

projectsRoute.get("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const row = await db.query.projects.findFirst({
    where: and(eq(projects.id, c.req.param("id")), eq(projects.userId, c.var.userId)),
  });
  if (!row) return c.json({ ok: false, error: "Project not found." }, 404);

  let files: ProjectFiles = {};
  if (row.filesJson) {
    try {
      files = JSON.parse(row.filesJson) as ProjectFiles;
    } catch {
      /* corrupt blob — return empty file set rather than 500 */
    }
  }
  return c.json({ ok: true, data: { ...toProject(row), files } });
});

projectsRoute.put("/:id", async (c) => {
  type UpdateBody = { name?: string; lastPrompt?: string; files?: ProjectFiles };
  const body = await c.req.json<UpdateBody>().catch(() => ({}) as UpdateBody);
  const db = createDb(c.env.DB);

  const [row] = await db
    .update(projects)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.lastPrompt !== undefined ? { lastPrompt: body.lastPrompt } : {}),
      ...(body.files !== undefined ? { filesJson: JSON.stringify(body.files) } : {}),
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(projects.id, c.req.param("id")), eq(projects.userId, c.var.userId)))
    .returning();

  if (!row) return c.json({ ok: false, error: "Project not found." }, 404);
  return c.json({ ok: true, data: toProject(row) });
});

projectsRoute.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  await db
    .delete(projects)
    .where(and(eq(projects.id, c.req.param("id")), eq(projects.userId, c.var.userId)));
  return c.json({ ok: true, data: { deleted: true } });
});
