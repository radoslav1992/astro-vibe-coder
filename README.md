# ⚡ Astro Vibe Coder

A conversational **micro-SaaS** that lets non-technical users **generate, preview, and deploy** high-performance Astro + Tailwind marketing websites — entirely through a chat interface.

- 💬 **Describe it** — tell the AI what you want in plain English.
- ⚡ **Live preview** — a real Astro dev server runs *in your browser* via WebContainers.
- 🚀 **One-click deploy** — publish straight to a fresh GitHub repo + Cloudflare Pages.

The UI follows a **Neubrutalism** aesthetic in a Claude.ai-style **Artifact** layout: chat on the left, a live preview canvas (with desktop/tablet/mobile toggles) on the right.

---

## Architecture

A pnpm-workspace monorepo so the edge backend and the frontend share types.

```text
astro-vibe-coder/
├── apps/
│   ├── frontend/         # Astro + React islands — dashboard & builder UI
│   └── worker/           # Cloudflare Worker — Hono.js API & AI orchestration
├── packages/
│   ├── shared-types/     # TS interfaces (AI payloads, deployment status, viewports)
│   └── database/         # Drizzle ORM schema + client for Cloudflare D1
├── pnpm-workspace.yaml
└── package.json
```

| Layer            | Technology                                                        |
| ---------------- | ----------------------------------------------------------------- |
| Frontend         | Astro (static routes) + React (interactive builder island)        |
| Edge API         | Hono.js on Cloudflare Workers                                      |
| Database         | Cloudflare D1 (SQLite) via Drizzle ORM                             |
| AI engine        | Google Gemini (`gemini-3.1-pro`) — constrained to emit Astro files |
| Preview engine   | WebContainers (StackBlitz) — Node + Astro dev server in-browser    |
| Deploy pipeline  | GitHub REST API → Cloudflare Pages → Cloudflare for SaaS (domains) |

### How the pieces talk

1. **Generation** — the React builder streams a prompt to `POST /api/generate`. The worker calls Gemini with a strict system prompt that forces a single JSON object of `path -> file contents`. Files are streamed back as NDJSON (`GenerateStreamChunk`s).
2. **Live preview** — the browser boots one WebContainer, mounts a base Astro project, then writes each generated file in as it arrives. Astro HMR refreshes the iframe live. The dev-server URL pipes into the Canvas.
3. **Deploy** — *Publish* snapshots the WebContainer's file system and posts it to `POST /api/deploy`. The worker creates a GitHub repo, commits the files in one tree-based commit, wires up Cloudflare Pages, and returns the live `*.pages.dev` URL. The UI polls `GET /api/deploy/:id` for stage updates.

---

## Getting started

### Prerequisites

- Node ≥ 20, pnpm ≥ 9
- A Chromium-based browser for the WebContainer preview (needs `SharedArrayBuffer` / cross-origin isolation)

### Install

```bash
pnpm install
```

### Configure secrets (worker)

Non-secret config lives in `apps/worker/wrangler.toml`. Secrets are set via Wrangler and never committed:

```bash
cd apps/worker
wrangler secret put GEMINI_API_KEY    # Google Generative Language API key
wrangler secret put GITHUB_TOKEN      # token with `repo` scope on your deploy org
wrangler secret put CF_API_TOKEN      # (optional) Cloudflare Pages + SSL-for-SaaS
wrangler secret put CF_ACCOUNT_ID     # (optional) for Pages/custom-domain calls
```

Edit `wrangler.toml` to set `GITHUB_ORG`, `CF_PAGES_PROJECT`, and your `ALLOWED_ORIGINS`.

### Set up the database (Cloudflare D1)

```bash
wrangler d1 create avc-db
# paste the returned database_id into apps/worker/wrangler.toml
pnpm db:generate                                  # generate migrations from the Drizzle schema
wrangler d1 migrations apply avc-db --remote      # apply them (omit --remote for local)
```

### Configure the frontend

```bash
cp apps/frontend/.env.example apps/frontend/.env
# set PUBLIC_API_URL to your worker URL (local default: http://localhost:8787)
```

### Run it

```bash
pnpm dev            # frontend (:4321) + worker (:8787) together
# or individually:
pnpm dev:frontend
pnpm dev:worker
```

Open <http://localhost:4321> for the landing page, or <http://localhost:4321/builder> for the builder.

---

## Useful commands

| Command              | What it does                                          |
| -------------------- | ----------------------------------------------------- |
| `pnpm dev`           | Run frontend + worker in parallel                     |
| `pnpm build`         | Build every package/app                               |
| `pnpm typecheck`     | Typecheck the whole workspace                         |
| `pnpm db:generate`   | Regenerate D1 migrations from the Drizzle schema      |

---

## Notes & guardrails

- **Cross-origin isolation:** WebContainers require COOP/COEP headers. They're set in `astro.config.mjs` (dev) and `apps/frontend/public/_headers` (Cloudflare Pages).
- **AI output contract:** the model is constrained to emit only a JSON file map; the worker validates and strips any stray prose/markdown before files reach the client (`apps/worker/src/lib/gemini.ts`).
- **Auth is stubbed:** the worker resolves a `demo-user` via an `x-user-id` header. Wire in real GitHub OAuth / sessions where marked in `apps/worker/src/index.ts`.
- **Deploy pipeline** runs in `ctx.waitUntil` so the client gets a deployment id immediately and polls for progress; each stage transition is persisted to D1 so it survives worker recycling.
