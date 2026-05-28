/**
 * WebContainer lifecycle manager.
 *
 * Boots a single WebContainer (StackBlitz's in-browser Node runtime), mounts
 * the base Astro boilerplate, runs `npm install` + `npm run dev`, and surfaces
 * the dev-server URL for the preview iframe. AI-generated files are written in
 * with `writeFiles`, and Astro's HMR reflects them live.
 *
 * Only ONE WebContainer may exist per browser tab — we enforce that with a
 * module-level singleton + boot promise.
 */

import { WebContainer } from "@webcontainer/api";
import type { ProjectFiles } from "@avc/shared-types";
import { BASE_PROJECT, toFileSystemTree } from "./boilerplate";

export type LogFn = (line: string) => void;

let instance: WebContainer | null = null;
let bootPromise: Promise<WebContainer> | null = null;

async function getContainer(): Promise<WebContainer> {
  if (instance) return instance;
  bootPromise ??= WebContainer.boot();
  instance = await bootPromise;
  return instance;
}

export interface PreviewHandle {
  /** Live dev-server URL to drop into the iframe. */
  url: string;
}

export class PreviewEngine {
  private container: WebContainer | null = null;
  private serverReady = false;
  private onLog: LogFn;
  private onUrl: (url: string) => void;

  constructor(opts: { onLog?: LogFn; onUrl?: (url: string) => void } = {}) {
    this.onLog = opts.onLog ?? (() => {});
    this.onUrl = opts.onUrl ?? (() => {});
  }

  /** Boot, mount the boilerplate, install deps, and start the dev server. */
  async start(initialFiles: ProjectFiles = {}): Promise<void> {
    this.onLog("Booting in-browser runtime…");
    this.container = await getContainer();

    const files = { ...BASE_PROJECT, ...initialFiles };
    await this.container.mount(toFileSystemTree(files) as never);

    this.container.on("server-ready", (_port, url) => {
      this.serverReady = true;
      this.onUrl(url);
    });
    this.container.on("error", (err) => this.onLog(`Error: ${err.message}`));

    this.onLog("Installing dependencies (npm install)…");
    const install = await this.container.spawn("npm", ["install"]);
    this.pipe(install.output);
    const code = await install.exit;
    if (code !== 0) throw new Error(`npm install failed with exit code ${code}`);

    this.onLog("Starting Astro dev server…");
    const dev = await this.container.spawn("npm", ["run", "dev"]);
    this.pipe(dev.output);
  }

  /** Overwrite/add files; Astro HMR picks up the change with no restart. */
  async writeFiles(files: ProjectFiles): Promise<void> {
    if (!this.container) throw new Error("Preview engine not started.");
    for (const [path, contents] of Object.entries(files)) {
      const dir = path.split("/").slice(0, -1).join("/");
      if (dir) await this.container.fs.mkdir(dir, { recursive: true });
      await this.container.fs.writeFile(path, contents);
    }
  }

  /** Read the full current virtual file system (used on Publish). */
  async snapshot(paths: string[]): Promise<ProjectFiles> {
    if (!this.container) throw new Error("Preview engine not started.");
    const out: ProjectFiles = {};
    for (const path of paths) {
      try {
        out[path] = await this.container.fs.readFile(path, "utf-8");
      } catch {
        /* file may not exist for every requested path */
      }
    }
    return out;
  }

  get isServerReady(): boolean {
    return this.serverReady;
  }

  private pipe(output: ReadableStream<string>): void {
    output.pipeTo(
      new WritableStream({
        write: (chunk) => {
          // Strip noisy ANSI escape codes for the log panel.
          this.onLog(chunk.replace(/\x1b\[[0-9;]*m/g, ""));
        },
      }),
    );
  }
}

/** Feature detection: WebContainers need SharedArrayBuffer (cross-origin isolation). */
export function isWebContainerSupported(): boolean {
  return typeof SharedArrayBuffer !== "undefined" && self.crossOriginIsolated === true;
}
