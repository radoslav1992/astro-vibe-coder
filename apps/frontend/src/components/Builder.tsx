import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage, DeploymentStatus, ProjectFiles } from "@avc/shared-types";
import { api, streamGenerate } from "../lib/api";
import { isWebContainerSupported, PreviewEngine } from "../lib/webcontainer";
import { ChatPanel } from "./ChatPanel";
import { Canvas } from "./Canvas";
import { Button } from "./ui/Button";

/**
 * The Artifact-style builder: chat on the left, live canvas on the right.
 *
 * Flow:
 *  1. On mount, boot the WebContainer (base Astro project) so the preview is
 *     ready before the first generation finishes.
 *  2. A prompt streams files from the worker; each file is written into the
 *     container and Astro HMR refreshes the iframe live.
 *  3. "Publish" snapshots the container's file system and hands it to the
 *     GitHub -> Cloudflare deploy pipeline, polling status until it's live.
 */
export function Builder() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [logs, setLogs] = useState<string[]>([]);
  const [deployment, setDeployment] = useState<DeploymentStatus | null>(null);

  const supported = useRef<boolean>(true);
  const engine = useRef<PreviewEngine | null>(null);
  // The full virtual file system as currently generated (for edit context + deploy fallback).
  const files = useRef<ProjectFiles>({});

  const log = useCallback((line: string) => setLogs((prev) => [...prev.slice(-400), line]), []);

  // Boot the preview engine once.
  useEffect(() => {
    supported.current = isWebContainerSupported();
    if (!supported.current) {
      setBooting(false);
      return;
    }
    const e = new PreviewEngine({ onLog: log, onUrl: (url) => { setPreviewUrl(url); setBooting(false); } });
    engine.current = e;
    e.start().catch((err) => { log(`Boot failed: ${err.message}`); setBooting(false); });
  }, [log]);

  const handleSend = useCallback(
    async (prompt: string) => {
      setBusy(true);
      setStatus("Thinking…");
      setMessages((m) => [...m, { role: "user", content: prompt }]);

      const history = messages;
      const generated: ProjectFiles = {};
      let summary = "";

      try {
        for await (const chunk of streamGenerate({
          prompt,
          history,
          currentFiles: Object.keys(files.current).length ? files.current : undefined,
        })) {
          if (chunk.type === "status") {
            setStatus(chunk.message);
          } else if (chunk.type === "file") {
            generated[chunk.file.path] = chunk.file.contents;
            // Stream each file straight into the live preview as it arrives.
            if (engine.current && supported.current) {
              setStatus(`Writing ${chunk.file.path}…`);
              await engine.current.writeFiles({ [chunk.file.path]: chunk.file.contents }).catch(() => {});
            }
          } else if (chunk.type === "done") {
            Object.assign(generated, chunk.files);
            summary = chunk.summary;
          } else if (chunk.type === "error") {
            throw new Error(chunk.message);
          }
        }

        files.current = { ...files.current, ...generated };
        setMessages((m) => [...m, { role: "assistant", content: summary || "Done — preview updated." }]);
      } catch (err) {
        setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${(err as Error).message}` }]);
      } finally {
        setBusy(false);
        setStatus("");
      }
    },
    [messages],
  );

  const handlePublish = useCallback(async () => {
    if (busy || Object.keys(files.current).length === 0) return;
    setBusy(true);
    setStatus("Publishing…");
    try {
      // Prefer a live snapshot from the container (captures any HMR edits);
      // fall back to the streamed file set if the container isn't available.
      let toDeploy = files.current;
      if (engine.current && supported.current) {
        const snap = await engine.current.snapshot(Object.keys(files.current));
        if (Object.keys(snap).length) toDeploy = snap;
      }

      const project = await api.createProject("My site", messages.at(-2)?.content);
      let dep = await api.deploy({
        projectId: project.id,
        files: toDeploy,
        siteName: project.name,
      });
      setDeployment(dep);

      // Poll until the pipeline reaches a terminal stage.
      while (dep.stage !== "deployed" && dep.stage !== "failed") {
        await new Promise((r) => setTimeout(r, 2500));
        dep = await api.deployStatus(dep.id);
        setDeployment(dep);
        setStatus(dep.message);
      }
    } catch (err) {
      setStatus("");
      setMessages((m) => [...m, { role: "assistant", content: `⚠️ Publish failed: ${(err as Error).message}` }]);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }, [busy, messages]);

  return (
    <div className="flex h-screen flex-col bg-paper">
      {/* Top bar */}
      <div className="brutal-border flex items-center justify-between border-b-2 bg-butter px-4 py-2">
        <a href="/" className="text-sm font-black tracking-tight hover:underline">← astro vibe coder</a>
        <div className="flex items-center gap-3">
          {deployment?.stage === "deployed" && deployment.liveUrl && (
            <a href={deployment.liveUrl} target="_blank" rel="noreferrer" className="brutal-border bg-mint px-3 py-1 text-xs font-bold">
              ● Live: {deployment.liveUrl.replace(/^https?:\/\//, "")}
            </a>
          )}
          <Button variant="primary" onClick={handlePublish} disabled={busy || Object.keys(files.current).length === 0}>
            🚀 Publish
          </Button>
        </div>
      </div>

      {/* Artifact layout: chat (left) + canvas (right) */}
      <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-[minmax(320px,38%)_1fr]">
        <div className="brutal-border min-h-0 border-b-2 md:border-b-0 md:border-r-2">
          <ChatPanel messages={messages} status={status} busy={busy} onSend={handleSend} />
        </div>
        <div className="min-h-0">
          <Canvas previewUrl={previewUrl} booting={booting} logs={logs} supported={supported.current} />
        </div>
      </div>
    </div>
  );
}
