/**
 * POST /api/generate
 *
 * Streams an AI-generated Astro site back to the browser as newline-delimited
 * JSON (NDJSON) — one `GenerateStreamChunk` per line. NDJSON keeps the client
 * parser trivial (`split("\n")`) while still being a true stream.
 */

import { Hono } from "hono";
import { stream } from "hono/streaming";
import type { GenerateRequest, GenerateStreamChunk } from "@avc/shared-types";
import { generateSite } from "../lib/gemini";
import type { AppBindings } from "../types";

export const generateRoute = new Hono<AppBindings>();

generateRoute.post("/", async (c) => {
  let body: GenerateRequest;
  try {
    body = await c.req.json<GenerateRequest>();
  } catch {
    return c.json({ ok: false, error: "Invalid JSON body." }, 400);
  }

  if (!body.prompt?.trim()) {
    return c.json({ ok: false, error: "A prompt is required." }, 400);
  }

  if (!c.env.GEMINI_API_KEY) {
    return c.json(
      { ok: false, error: "Server is missing GEMINI_API_KEY. Set it with `wrangler secret put GEMINI_API_KEY`." },
      500,
    );
  }

  c.header("content-type", "application/x-ndjson; charset=utf-8");
  c.header("cache-control", "no-cache");
  c.header("x-content-type-options", "nosniff");

  return stream(c, async (s) => {
    const write = (chunk: GenerateStreamChunk) => s.write(JSON.stringify(chunk) + "\n");
    try {
      for await (const chunk of generateSite({
        apiKey: c.env.GEMINI_API_KEY,
        model: c.env.GEMINI_MODEL,
        prompt: body.prompt,
        history: body.history,
        currentFiles: body.currentFiles,
      })) {
        await write(chunk);
      }
    } catch (err) {
      await write({ type: "error", message: (err as Error).message });
    }
  });
});
