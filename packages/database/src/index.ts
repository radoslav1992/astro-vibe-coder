/**
 * Database access helpers.
 *
 * The worker passes its bound D1 instance (`env.DB`) to `createDb`, which wraps
 * it in a typed Drizzle client. Re-export the schema so callers only need a
 * single import: `import { createDb, projects } from "@avc/database";`
 */

import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";

export type Database = DrizzleD1Database<typeof schema>;

export function createDb(d1: D1Database): Database {
  return drizzle(d1, { schema });
}

export * from "./schema";
export { schema };
