/**
 * Thin client for the Hono worker API.
 *
 * `streamGenerate` parses the NDJSON stream from /api/generate into typed
 * chunks; everything else is plain JSON.
 */

import type {
  ApiResult,
  DeployRequest,
  DeploymentStatus,
  GenerateRequest,
  GenerateStreamChunk,
  Project,
} from "@avc/shared-types";

const API_URL = import.meta.env.PUBLIC_API_URL ?? "http://localhost:8787";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = (await res.json()) as ApiResult<T>;
  if (!body.ok) throw new Error(body.error);
  return body.data;
}

/**
 * Generate (or edit) a site. Yields chunks as they arrive so the UI can show
 * live progress and stream files into the WebContainer.
 */
export async function* streamGenerate(
  req: GenerateRequest,
  signal?: AbortSignal,
): AsyncGenerator<GenerateStreamChunk> {
  const res = await fetch(`${API_URL}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });

  if (!res.ok || !res.body) {
    let message = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      /* non-JSON error body */
    }
    yield { type: "error", message };
    return;
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed) yield JSON.parse(trimmed) as GenerateStreamChunk;
    }
  }
  if (buffer.trim()) yield JSON.parse(buffer.trim()) as GenerateStreamChunk;
}

export const api = {
  listProjects: () => json<Project[]>("/api/projects"),
  createProject: (name: string, prompt?: string) =>
    json<Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name, prompt }),
    }),

  deploy: (req: DeployRequest) =>
    json<DeploymentStatus>("/api/deploy", {
      method: "POST",
      body: JSON.stringify(req),
    }),
  deployStatus: (id: string) => json<DeploymentStatus>(`/api/deploy/${id}`),
};
