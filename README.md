# Decidra

[Live demo](https://decidra-sooty.vercel.app/) · [GitHub repository](https://github.com/Mr-Suraj1/decidra)

Technical decisions, backed by sources you can check.

Decidra will turn a developer’s question into a decision brief with numbered sources and explicit warnings for unsupported claims.

**Session 6.5 · Model provider choice.** Enter a decision question or choose an example, then add any relevant context and options.

Gemini is the default. In [Google AI Studio](https://aistudio.google.com/apikey), create an API key for a free-tier project and enter it in the Gemini field. No card is required for the free tier. Check [your project limits](https://aistudio.google.com/rate-limit) before running multiple briefs.

You can also select OpenAI and enter a [funded API key](https://platform.openai.com/). Switching providers clears the model key. Both choices require a Tavily key. Keys stay in page memory until cleared or reloaded. Select **Generate decision brief** to run.
Follow progress, select a citation to inspect its source, and download the brief as Markdown.

## Research API

Send `POST /api/research` with a JSON body containing a required `question`, optional `context` and optional `options` array. Always send `x-tavily-key` and the selected model key.

- Gemini (`gemini-3.5-flash-lite`) uses `x-gemini-key`. Set `x-model-provider` to `gemini` or omit it.
- OpenAI (`gpt-5.4-mini`) uses `x-openai-key` and requires `x-model-provider: openai`.

Production uses request headers only. Invalid providers, invalid input and missing keys return HTTP 400. Bodies over 16 KiB return 413.

Read `application/x-ndjson` one JSON object per line. A stream begins with `run_started`. Each stage emits `stage_started` and, on completion, `stage_completed`. Search emits `sources_found` before synthesis. A `brief_ready` event includes the brief and its Markdown.

- `run_completed` reports `success` or `partial`. Partial results include a reason when review is unavailable or no supported reasons remain.
- `run_failed` reports `failed`, the stage, code and safe message. Fewer than five sources ends the run with the available sources attached.

The terminal event reports latency and estimates OpenAI cost from reported token usage. The UI shows the Gemini free-tier price ($0). Decidra cannot detect your billing tier. Paid Gemini usage and Tavily charges are excluded. The run deadline is 120 seconds. Disconnecting cancels work. Retry with a new POST.

## Local setup

Use Node.js 22.24 or a compatible newer LTS release and npm.

```sh
git clone https://github.com/Mr-Suraj1/decidra.git decidra
cd decidra
npm install
npm run dev
```

Open http://127.0.0.1:3000 and check http://127.0.0.1:3000/api/health for the status, app name and version.

For optional local reuse, create a git-ignored `.env.local` in the project root. Set `DECIDRA_LOCAL_KEYS=1` and fill in `GEMINI_API_KEY` and `TAVILY_API_KEY` there. Restart `npm run dev` and check **Use Gemini and Tavily keys from the local development server**. The browser sends a flag and the server supplies both keys. This requires same-origin requests on localhost or 127.0.0.1 in development. Keep the development server private. Local files are plaintext and may sync if your folder is cloud-backed. Never upload this file or set these variables on Vercel.

## Stack and scripts

Next.js App Router, React, TypeScript, Tailwind CSS and Zod in one Vercel project.

- `npm run dev` starts the development server.
- `npm run lint` checks source files with ESLint.
- `npm test` runs the UI, route and research tests offline.
- `npm run build` builds the production app.
- `npm start` serves the production build.

## Project structure

- `app/` contains the page, layout and API routes.
- `components/` contains the decision form, streaming client and brief views. `lib/research/` contains the pipeline and shared schemas.
- `tests/` contains the offline suite. `evals/` reserves the benchmark dataset.
- `docs/` contains the [PRD](docs/PRD.md) and [architecture notes](docs/architecture.md).

## Roadmap

- [x] 1. Restructure, scaffold and verify the first Vercel deployment
- [x] 2. Define models and rank structured search results
- [x] 3. Generate cited briefs and Markdown
- [x] 4. Verify citations and flag unsupported claims
- [x] 5. Stream research progress and terminal states
- [x] 6. Build the decision brief interface
- [ ] 7. Add visitor-supplied keys, safety controls and accessibility checks
- [ ] 8. Benchmark quality and publish launch documentation
