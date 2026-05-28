/**
 * Drizzle ORM schema for Cloudflare D1 (SQLite).
 *
 * D1 is SQLite, so we use the `sqlite-core` builders. Timestamps are stored as
 * ISO-8601 text (`text` columns) rather than unix integers — it keeps the rows
 * human-readable in the D1 console and maps cleanly to the string timestamps in
 * `@avc/shared-types`.
 */

import { sql } from "drizzle-orm";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { DEPLOYMENT_STAGES } from "@avc/shared-types";

/** `crypto.randomUUID()` is available in the Workers runtime. */
const uuid = () => crypto.randomUUID();
const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const users = sqliteTable("users", {
  id: text("id").primaryKey().$defaultFn(uuid),
  email: text("email").notNull().unique(),
  name: text("name"),
  /** GitHub OAuth token used when deploying on the user's behalf (encrypted at rest in prod). */
  githubToken: text("github_token"),
  createdAt: text("created_at").notNull().default(now),
});

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey().$defaultFn(uuid),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    lastPrompt: text("last_prompt"),
    /** Latest approved virtual file system, serialised as JSON. */
    filesJson: text("files_json"),
    deploymentUrl: text("deployment_url"),
    githubRepo: text("github_repo"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (table) => ({
    byUser: index("projects_user_idx").on(table.userId),
  }),
);

export const deployments = sqliteTable(
  "deployments",
  {
    id: text("id").primaryKey().$defaultFn(uuid),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** One of DEPLOYMENT_STAGES — enforced at the app layer for portability. */
    stage: text("stage", { enum: DEPLOYMENT_STAGES })
      .notNull()
      .default("queued"),
    message: text("message").notNull().default(""),
    githubRepo: text("github_repo"),
    liveUrl: text("live_url"),
    customDomain: text("custom_domain"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (table) => ({
    byProject: index("deployments_project_idx").on(table.projectId),
  }),
);

export type UserRow = typeof users.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type DeploymentRow = typeof deployments.$inferSelect;

export type NewUser = typeof users.$inferInsert;
export type NewProject = typeof projects.$inferInsert;
export type NewDeployment = typeof deployments.$inferInsert;
