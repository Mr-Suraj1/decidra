# Decidra

[Live demo](https://decidra-sooty.vercel.app/) · [GitHub repository](https://github.com/Mr-Suraj1/decidra)

Technical decisions, backed by sources you can check.

Decidra turns a developer’s question into a decision brief with numbered sources and explicit warnings for unsupported claims.

**Session 7 of 8 · Shared demo and personal keys.** Enter a decision question or choose an example, then add any relevant context and options.

When the shared demo is available, leave both fields blank and select **Generate decision brief**. No passcode is required. To use your own quota, open **API keys** and provide both keys.

Gemini is the default. In [Google AI Studio](https://aistudio.google.com/apikey), create an API key for a free-tier project and enter it in the Gemini field. No card is required for the free tier. Check [your project limits](https://aistudio.google.com/rate-limit) before running multiple briefs.

You can also select OpenAI and enter a [funded API key](https://platform.openai.com/). Switching providers clears the model key. For personal runs also add a [Tavily key](https://app.tavily.com/). Keys stay in page memory until cleared or reloaded. Select **Generate decision brief** to run.
Follow progress, select a citation to inspect its source, and download the brief as Markdown.

## Privacy & keys

- Decidra keeps visitor keys in page memory until refresh or clearing. For each run the hosted app sends them over HTTPS to its API, which uses each key with its provider. Decidra does not save or log visitor keys.
- Tavily receives the question and options. Gemini or OpenAI receives the question, context, options and source snippets. [Google may use free-tier inputs and outputs to improve its products](https://aistudio.google.com/docs/terms). Avoid private data. Check Google’s eligibility and regional restrictions before offering the demo.
- To enable shared runs, the owner sets `GEMINI_API_KEY` and `TAVILY_API_KEY` in Vercel's Production environment and redeploys with the system variable `VERCEL_ENV=production` available. Never use a public prefix or commit values. Only availability reaches the browser. Anyone can exhaust shared quota or incur costs if billing is enabled. Remove either key and redeploy to disable sharing.
- Each serverless instance allows a burst of five runs per IP and refills one every two minutes. This is best-effort because memory resets on cold starts and is separate across instances. Invalid requests cost no tokens. HTTP 429 includes `Retry-After` in seconds. One page allows ten accepted runs including retries, one at a time. Refresh starts a new page session.
- The production CSP uses a fresh script nonce, same-origin resources and inline styles for Next.js. Development also permits script evaluation for tooling.

## Research API

Send `POST /api/research` with a JSON body containing a required `question`, optional `context` and optional `options` array. With shared Gemini enabled, omit all key headers to use it. For BYOK send `x-tavily-key` and the selected model key. Never mix partial pairs with shared keys.

- Gemini (`gemini-3.5-flash-lite`) uses `x-gemini-key`. Set `x-model-provider` to `gemini` or omit it.
- OpenAI (`gpt-5.4-mini`) uses `x-openai-key` and requires `x-model-provider: openai`.

OpenAI always requires BYOK. Limits are 300 characters for the question, 2,000 for context, five options of 60 characters each and 512 characters per key. Invalid providers, invalid input and missing keys return HTTP 400. Bodies over 16 KiB return 413.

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
- [x] 7. Add visitor-supplied keys, safety controls and accessibility checks
- [ ] 8. Benchmark quality and publish launch documentation
