# Decidra

[Live demo](https://decidra-sooty.vercel.app/) · [GitHub repository](https://github.com/Mr-Suraj1/decidra)

Technical decisions, backed by sources you can check.

Decidra will turn a developer’s question into a decision brief with numbered sources and explicit warnings for unsupported claims.

**Session 5 of 8 · Streaming research API.** Search, synthesis and verification run through one async generator. The landing page form is still disabled.

## Research API

Send `POST /api/research` with a JSON body containing a required `question`, optional `context` and optional `options` array. Supply both `x-openai-key` and `x-tavily-key` headers on every request. The route uses only those headers. Invalid input or missing keys return HTTP 400. Bodies over 16 KiB return 413.

Read `application/x-ndjson` one JSON object per line. A stream begins with `run_started`. Each stage emits `stage_started` and, on completion, `stage_completed`. Search emits `sources_found` before synthesis. A `brief_ready` event includes the brief and its Markdown.

- `run_completed` reports `success` or `partial`. Partial results include a reason when review is unavailable or no supported reasons remain.
- `run_failed` reports `failed`, the stage, code and safe message. Fewer than five sources ends the run with the available sources attached.

The terminal event reports latency and, when supplied, estimated USD for reported OpenAI token usage only. The run deadline is 120 seconds. Disconnecting cancels work. Retry with a new POST.

## Local setup

Use Node.js 22.24 or a compatible newer LTS release and npm.

```sh
git clone https://github.com/Mr-Suraj1/decidra.git decidra
cd decidra
npm install
cp .env.example .env.local
npm run dev
```

On Windows PowerShell use `Copy-Item .env.example .env.local` for the copy step. Session 1 requires no credentials. Open http://localhost:3000 and check http://localhost:3000/api/health for the status, app name and version.

## Stack and scripts

Next.js App Router, React, TypeScript, Tailwind CSS and Zod in one Vercel project.

- `npm run dev` starts the development server.
- `npm run lint` checks source files with ESLint.
- `npm test` runs the health, schema, search, synthesis, rendering and verification tests offline.
- `npm run build` builds the production app.
- `npm start` serves the production build.

## Project structure

- `app/` contains the page, layout and API routes.
- `components/` reserves the UI. `lib/research/` contains schemas, errors, search, synthesis, verification and Markdown rendering.
- `tests/` contains the offline suite. `evals/` reserves the benchmark dataset.
- `docs/` contains the [PRD](docs/PRD.md) and [architecture notes](docs/architecture.md).

## Roadmap

- [x] 1. Restructure, scaffold and verify the first Vercel deployment
- [x] 2. Define models and rank structured search results
- [x] 3. Generate cited briefs and Markdown
- [x] 4. Verify citations and flag unsupported claims
- [x] 5. Stream research progress and terminal states
- [ ] 6. Build the decision brief interface
- [ ] 7. Add visitor-supplied keys, safety controls and accessibility checks
- [ ] 8. Benchmark quality and publish launch documentation
