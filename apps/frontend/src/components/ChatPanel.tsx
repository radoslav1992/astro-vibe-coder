import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@avc/shared-types";
import { Button } from "./ui/Button";

interface Props {
  messages: ChatMessage[];
  /** Live status line shown while the AI works (empty when idle). */
  status: string;
  busy: boolean;
  onSend: (prompt: string) => void;
}

const SUGGESTIONS = [
  "Build a landing page for a real estate tracker",
  "Make a portfolio for a freelance photographer",
  "Create a waitlist page for an AI note-taking app",
];

/** Left panel: minimalist Neubrutalist chat. */
export function ChatPanel({ messages, status, busy, onSend }: Props) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const submit = () => {
    const prompt = draft.trim();
    if (!prompt || busy) return;
    onSend(prompt);
    setDraft("");
  };

  return (
    <div className="flex h-full flex-col bg-lilac/40">
      <header className="brutal-border border-b-2 bg-lilac px-4 py-3">
        <h1 className="text-lg font-black tracking-tight">⚡ Vibe Coder</h1>
        <p className="text-xs font-semibold text-ink/70">Describe it. Watch it build.</p>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-ink/70">Try one of these:</p>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => onSend(s)}
                disabled={busy}
                className="brutal-card block w-full px-3 py-2 text-left text-sm font-medium hover:-translate-y-[1px] disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) => (
          <div
            key={i}
            className={`brutal-border max-w-[90%] px-3 py-2 text-sm ${
              m.role === "user" ? "ml-auto bg-sky" : "mr-auto bg-white"
            }`}
          >
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-ink/50">
              {m.role === "user" ? "You" : "Vibe Coder"}
            </span>
            <p className="whitespace-pre-wrap leading-snug">{m.content}</p>
          </div>
        ))}

        {busy && status && (
          <div className="brutal-border mr-auto flex max-w-[90%] items-center gap-2 bg-mint px-3 py-2 text-sm font-semibold">
            <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-ink" />
            {status}
          </div>
        )}
      </div>

      <div className="brutal-border border-t-2 bg-white p-3">
        <textarea
          className="brutal-input mb-2 h-20 resize-none font-medium"
          placeholder="Describe your website, or ask for a change…"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-ink/50">⌘/Ctrl + Enter</span>
          <Button variant="primary" onClick={submit} disabled={busy || !draft.trim()}>
            {busy ? "Building…" : "Send →"}
          </Button>
        </div>
      </div>
    </div>
  );
}
