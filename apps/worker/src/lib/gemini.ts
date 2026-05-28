/**
 * Gemini orchestration.
 *
 * Talks to the Google Generative Language REST API (streamGenerateContent) and
 * turns the model output into a structured stream of `GenerateStreamChunk`s.
 *
 * The model is constrained — via the system instruction below — to return a
 * single JSON object describing a virtual file system of Astro + Tailwind files.
 * We parse that JSON, validate it, and only surface clean files to the client.
 */

import type {
  ChatMessage,
  GenerateStreamChunk,
  ProjectFiles,
} from "@avc/shared-types";

/**
 * The PRD specifies "Gemini 3.1 Pro". That maps to the API model id below.
 * Override with the `GEMINI_MODEL` env var if the deployed alias differs.
 */
const DEFAULT_MODEL = "gemini-3.1-pro";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Strict system instruction. The single most important guardrail in the app:
 * it forces the model to emit ONLY a JSON object of valid Astro project files,
 * never prose, never markdown fences.
 */
export const SYSTEM_PROMPT = `You are an expert Astro + Tailwind CSS engineer powering a website builder.
You generate complete, production-ready, high-performance marketing websites.

OUTPUT CONTRACT — follow exactly:
- Respond with a SINGLE JSON object and nothing else. No markdown, no code fences, no commentary.
- The JSON shape is:
  {
    "summary": string,            // one short sentence describing what you built/changed
    "files": {                    // map of relative path -> full file contents
      "src/pages/index.astro": "...",
      "src/components/Hero.astro": "...",
      "tailwind.config.mjs": "...",
      ...
    }
  }

RULES FOR THE GENERATED SITE:
- Use Astro components (.astro files). Pages live in src/pages, components in src/components.
- Always include src/pages/index.astro as the entry page.
- Always include a tailwind.config.mjs configured for Astro (content globs covering ./src/**/*.{astro,html,js,jsx,ts,tsx}).
- Style exclusively with Tailwind utility classes. Do NOT use external UI libraries.
- Produce semantic, accessible HTML (proper headings, alt text, labelled controls).
- Keep it static and dependency-free beyond Astro + Tailwind so it builds with "npm run build".
- Prefer a clean, modern, conversion-focused marketing layout (hero, features, social proof, CTA, footer) unless the user asks otherwise.
- When the user asks to EDIT an existing site, return the full updated contents of every file you change, and only the files you change.

Never break the JSON contract, even if the request is ambiguous — make reasonable assumptions and still return valid JSON.`;

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

function toGeminiContents(
  prompt: string,
  history: ChatMessage[],
  currentFiles?: ProjectFiles,
): GeminiContent[] {
  const contents: GeminiContent[] = [];

  for (const m of history) {
    if (m.role === "system") continue;
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }

  let userText = prompt;
  if (currentFiles && Object.keys(currentFiles).length > 0) {
    userText =
      `Here is the current project file system as JSON:\n` +
      `${JSON.stringify(currentFiles)}\n\n` +
      `Apply this change: ${prompt}`;
  }
  contents.push({ role: "user", parts: [{ text: userText }] });

  return contents;
}

/** Extract a JSON object from a possibly-noisy model response. */
function parseModelJson(raw: string): { summary: string; files: ProjectFiles } {
  let text = raw.trim();

  // Strip accidental markdown fences if the model adds them anyway.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) text = fence[1].trim();

  // Fall back to the outermost { ... } if there's leading/trailing chatter.
  if (!text.startsWith("{")) {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1) text = text.slice(start, end + 1);
  }

  const parsed = JSON.parse(text) as {
    summary?: string;
    files?: Record<string, unknown>;
  };

  if (!parsed.files || typeof parsed.files !== "object") {
    throw new Error("Model response did not contain a 'files' object.");
  }

  const files: ProjectFiles = {};
  for (const [path, contents] of Object.entries(parsed.files)) {
    if (typeof contents === "string") files[path] = contents;
  }

  if (Object.keys(files).length === 0) {
    throw new Error("Model returned an empty file set.");
  }

  return { summary: parsed.summary ?? "Generated your site.", files };
}

/**
 * Calls Gemini and yields a structured stream. We let the network stream the
 * raw text (so we can show "thinking…" progress), accumulate it, then parse the
 * final JSON into discrete file chunks.
 */
export async function* generateSite(opts: {
  apiKey: string;
  model?: string;
  prompt: string;
  history?: ChatMessage[];
  currentFiles?: ProjectFiles;
}): AsyncGenerator<GenerateStreamChunk> {
  const model = opts.model ?? DEFAULT_MODEL;
  const url = `${API_BASE}/${model}:streamGenerateContent?alt=sse&key=${opts.apiKey}`;

  yield { type: "status", message: "Designing your site…" };

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: toGeminiContents(
      opts.prompt,
      opts.history ?? [],
      opts.currentFiles,
    ),
    generationConfig: {
      temperature: 0.6,
      maxOutputTokens: 32768,
      responseMimeType: "application/json",
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => res.statusText);
    yield { type: "error", message: `Gemini API error (${res.status}): ${detail}` };
    return;
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;

    // Server-Sent Events: split on blank lines, parse `data:` payloads.
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const evt of events) {
      const line = evt.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const delta: string =
          json?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text ?? "")
            .join("") ?? "";
        if (delta) {
          full += delta;
          yield { type: "text", delta };
        }
      } catch {
        // Partial JSON across chunk boundaries — ignore and keep accumulating.
      }
    }
  }

  yield { type: "status", message: "Assembling project files…" };

  try {
    const { summary, files } = parseModelJson(full);
    for (const [path, contents] of Object.entries(files)) {
      yield { type: "file", file: { path, contents } };
    }
    yield { type: "done", files, summary };
  } catch (err) {
    yield {
      type: "error",
      message: `Failed to parse generated site: ${(err as Error).message}`,
    };
  }
}
