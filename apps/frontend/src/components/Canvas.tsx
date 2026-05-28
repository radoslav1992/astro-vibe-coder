import { useState } from "react";
import { VIEWPORT_PRESETS, type ViewportName } from "@avc/shared-types";
import { Button } from "./ui/Button";

interface Props {
  /** Dev-server URL from the WebContainer; null until the server is ready. */
  previewUrl: string | null;
  booting: boolean;
  /** Raw boot/build log lines. */
  logs: string[];
  supported: boolean;
}

const ICONS: Record<ViewportName, string> = { desktop: "🖥", tablet: "📱", mobile: "📲" };

/** Right panel: the live preview "Canvas" with device toggles. */
export function Canvas({ previewUrl, booting, logs, supported }: Props) {
  const [viewport, setViewport] = useState<ViewportName>("desktop");
  const [showLogs, setShowLogs] = useState(false);
  const preset = VIEWPORT_PRESETS[viewport];
  const isDesktop = viewport === "desktop";

  return (
    <div className="flex h-full flex-col bg-mint/30">
      <header className="brutal-border flex items-center justify-between border-b-2 bg-mint px-4 py-2">
        <div className="flex items-center gap-2">
          {(Object.keys(VIEWPORT_PRESETS) as ViewportName[]).map((name) => (
            <button
              key={name}
              onClick={() => setViewport(name)}
              className={`brutal-border px-3 py-1 text-sm font-bold transition-transform active:translate-x-[1px] active:translate-y-[1px] ${
                viewport === name ? "bg-ink text-white" : "bg-white"
              }`}
              title={VIEWPORT_PRESETS[name].label}
            >
              {ICONS[name]} {VIEWPORT_PRESETS[name].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-xs font-bold text-ink/60 sm:inline">
            {preset.width}×{preset.height}
          </span>
          <Button className="px-2 py-1 text-xs" onClick={() => setShowLogs((s) => !s)}>
            {showLogs ? "Hide logs" : "Logs"}
          </Button>
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noreferrer">
              <Button className="px-2 py-1 text-xs">Open ↗</Button>
            </a>
          )}
        </div>
      </header>

      <div className="relative flex-1 overflow-auto bg-[repeating-linear-gradient(45deg,#0000_0_10px,#00000008_10px_20px)] p-4">
        {!supported ? (
          <Notice
            title="Cross-origin isolation required"
            body="The in-browser preview needs SharedArrayBuffer. Serve the app with COOP/COEP headers (already configured in astro.config.mjs) and use a Chromium-based browser."
          />
        ) : booting && !previewUrl ? (
          <Notice title="Booting preview…" body="Spinning up Node, installing Astro & Tailwind, starting the dev server. First boot takes ~20–40s." spin />
        ) : !previewUrl ? (
          <Notice title="No preview yet" body="Send a prompt in the chat to generate your first site." />
        ) : (
          <div
            className="mx-auto h-full bg-white shadow-brutal-lg transition-all"
            style={
              isDesktop
                ? { width: "100%", border: "2px solid #111" }
                : { width: preset.width, maxWidth: "100%", height: preset.height, border: "2px solid #111" }
            }
          >
            <iframe
              key={viewport}
              src={previewUrl}
              title="Live preview"
              className="h-full w-full"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          </div>
        )}
      </div>

      {showLogs && (
        <pre className="brutal-border h-40 overflow-auto border-t-2 bg-ink p-3 font-mono text-xs text-mint">
          {logs.length ? logs.join("") : "No logs yet."}
        </pre>
      )}
    </div>
  );
}

function Notice({ title, body, spin }: { title: string; body: string; spin?: boolean }) {
  return (
    <div className="grid h-full place-items-center">
      <div className="brutal-card max-w-md p-6 text-center">
        {spin && <div className="mx-auto mb-4 h-8 w-8 animate-spin border-4 border-ink border-t-transparent" />}
        <h3 className="mb-2 text-lg font-black">{title}</h3>
        <p className="text-sm font-medium text-ink/70">{body}</p>
      </div>
    </div>
  );
}
