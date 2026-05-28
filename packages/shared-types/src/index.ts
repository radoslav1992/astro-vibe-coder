/**
 * @avc/shared-types
 *
 * The single source of truth for the data contracts shared between the
 * Cloudflare Worker (edge API) and the Astro/React frontend.
 *
 * Keep this package framework-agnostic: no runtime dependencies, only types
 * and small const maps. Both sides import from here so a change to a payload
 * shape is a compile error on whichever side is out of date.
 */

/* -------------------------------------------------------------------------- */
/*  Virtual file system                                                        */
/* -------------------------------------------------------------------------- */

/**
 * A flat map of POSIX-style relative paths to file contents.
 *
 * This is the lingua franca for moving a project's code around: the AI emits
 * one, the WebContainer mounts one, and the deploy pipeline commits one.
 *
 * Example:
 * ```ts
 * { "src/pages/index.astro": "---\n---\n<h1>Hi</h1>", "package.json": "{...}" }
 * ```
 */
export type ProjectFiles = Record<string, string>;

/** A single generated/edited file, used when streaming incremental updates. */
export interface GeneratedFile {
  /** POSIX relative path, e.g. `src/pages/index.astro`. */
  path: string;
  /** Full file contents. */
  contents: string;
}

/* -------------------------------------------------------------------------- */
/*  Chat / AI generation                                                       */
/* -------------------------------------------------------------------------- */

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** Request body for `POST /api/generate`. */
export interface GenerateRequest {
  /** The project this generation belongs to (optional for anonymous drafts). */
  projectId?: string;
  /** The user's newest instruction. */
  prompt: string;
  /** Prior conversation, oldest first. Used for iterative edits. */
  history?: ChatMessage[];
  /**
   * The current virtual file system, so the model can edit in place rather
   * than regenerate from scratch on follow-up turns.
   */
  currentFiles?: ProjectFiles;
}

/**
 * Server-Sent-Event style chunks streamed back from `POST /api/generate`.
 * The frontend reads these off a `ReadableStream` and updates the UI live.
 */
export type GenerateStreamChunk =
  | { type: "status"; message: string }
  | { type: "text"; delta: string }
  | { type: "file"; file: GeneratedFile }
  | { type: "done"; files: ProjectFiles; summary: string }
  | { type: "error"; message: string };

/* -------------------------------------------------------------------------- */
/*  Projects                                                                   */
/* -------------------------------------------------------------------------- */

export interface Project {
  id: string;
  userId: string;
  name: string;
  /** Most recent natural-language prompt that produced the current code. */
  lastPrompt: string | null;
  /** Latest known deployment, if any. */
  deploymentUrl: string | null;
  githubRepo: string | null;
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/*  Deployment pipeline (GitHub -> Cloudflare Pages)                           */
/* -------------------------------------------------------------------------- */

export const DEPLOYMENT_STAGES = [
  "queued",
  "creating_repo",
  "committing_files",
  "building",
  "deployed",
  "failed",
] as const;

export type DeploymentStage = (typeof DEPLOYMENT_STAGES)[number];

/** Request body for `POST /api/deploy`. */
export interface DeployRequest {
  projectId: string;
  /** The approved codebase extracted from the WebContainer. */
  files: ProjectFiles;
  /** Desired repo/site slug, e.g. `acme-landing`. Server sanitises it. */
  siteName: string;
}

/** Response from `POST /api/deploy` and `GET /api/deploy/:id`. */
export interface DeploymentStatus {
  id: string;
  projectId: string;
  stage: DeploymentStage;
  /** Human-readable progress message for the UI. */
  message: string;
  githubRepo: string | null;
  /** The live `*.pages.dev` URL once `stage === "deployed"`. */
  liveUrl: string | null;
  customDomain: string | null;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/*  Viewport presets (Canvas device toggles)                                   */
/* -------------------------------------------------------------------------- */

export type ViewportName = "desktop" | "tablet" | "mobile";

export interface ViewportPreset {
  name: ViewportName;
  label: string;
  width: number;
  height: number;
}

export const VIEWPORT_PRESETS: Record<ViewportName, ViewportPreset> = {
  desktop: { name: "desktop", label: "Desktop", width: 1280, height: 800 },
  tablet: { name: "tablet", label: "Tablet", width: 768, height: 1024 },
  mobile: { name: "mobile", label: "Mobile", width: 390, height: 844 },
};

/* -------------------------------------------------------------------------- */
/*  Generic API envelope                                                       */
/* -------------------------------------------------------------------------- */

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };
