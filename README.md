# Decidra

[Live demo](https://decidra-sooty.vercel.app/) · [GitHub repository](https://github.com/Mr-Suraj1/decidra)

Technical decisions, backed by sources you can check.

Decidra turns a developer’s question into a decision brief with numbered sources and explicit warnings for unsupported claims.

Enter a technical question or choose an example. Add optional context and alternatives, then select **Generate decision brief**. The page uses Gemini and Tavily with no login, passcode, key fields or provider selector. Follow progress, select a citation to inspect its source, and download the brief as Markdown.

[View a real production brief screenshot](docs/live-brief.png) · [Architecture](docs/architecture.md)

## Privacy & keys

- The owner accepts the risk of strangers exhausting the shared free quota for this portfolio demo. If either provider runs out, nobody can generate a brief in the UI until quota resets. There is no visitor-key fallback in the UI. Keep billing and automatic upgrades off on both provider accounts to avoid charges. Personal keys and OpenAI are API-only options.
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
npm ci
```

For local research the git-ignored `.env.local` configuration is `DECIDRA_LOCAL_KEYS=1`, `GEMINI_API_KEY` and `TAVILY_API_KEY` ([AI Studio](https://aistudio.google.com/apikey), [Tavily](https://app.tavily.com/)). Run `npm run dev` after configuration. Open http://127.0.0.1:3000 and check /api/health. The server enables research automatically for same-origin loopback requests. Keep local secrets out of cloud sync and version control. A local production build does not use the development keys.

## Vercel deployment

Import your GitHub fork into Vercel as a Next.js project with the directory containing package.json as root. Use the default build settings. In Settings → Environment Variables add both provider variables above for Production only. Leave the development flag unset and enable system environment variables. Redeploy production, check /api/health and generate an example brief. Preview deployments do not serve shared keys.

## Evaluation

### 2026-12-22 UTC · `gemini-3.5-flash-lite` · n=20 live questions

Automated metrics use the latest saved checkpoint per [question](evals/topics.json) in `evals/results/`, cross-checked against `summary.json`. Timings exclude earlier attempts. The project owner supplied the human verdicts separately.

- **Outcomes** — 20/20 successful, 0/20 partial, 0/20 failed. Earlier synthesis attempts for q02 and q07 recorded `provider_unavailable`. Both succeeded on retry.
- **Citation resolution** — 135/135 retained citation occurrences (100%) referenced a source in the same brief. This checks ID validity only.
- **Automated reviewer flags** — 2/87 findings (2.30%) flagged as unsupported across 20/20 reviewed briefs. The denominator includes 85 retained reasons and risks plus both flags.
- **Human claim support** — The project owner reviewed two cited findings per brief across all 20 briefs. The cited evidence fully supported 36/40 findings (90%), partly supported 4/40 (10%) and left 0/40 unsupported (0%). These verdicts apply only to the sample.
  - Partly supported findings were q02 finding 1, q04 finding 1, q08 finding 2 and q16 finding 2.
- **Source quality** — Primary-source coverage was weak. Only 6/199 returned sources (3.02%) met the [classification rule](evals/report.ts). Counts include repeated sources across questions. The human review assessed whether the cited evidence supported each claim. It did not establish source authority or independent factual accuracy.
  - Framework migration — 1/40 (2.5%)
  - **Library comparison — 0/40 (0%)**
  - Database/stack adoption — 2/39 (5.13%)
  - Production suitability — 3/40 (7.5%)
  - **Infrastructure/operations — 0/40 (0%)**
- **Latency** — median and minimum–maximum in seconds, measured separately for each stage and end to end.
  - Search (20/20) — 1.033 s (0.494–1.912)
  - Synthesis (20/20) — 3.089 s (1.769–15.727)
  - Verification (20/20) — 1.825 s (0.907–7.635)
  - Total (20/20) — 6.183 s (3.714–19.800)
- **Gemini free tier** — $0 per brief recorded for 20/20 briefs. The evaluator assigns this value under free-tier assumptions. It excludes Tavily and does not measure billing or predict paid pricing.
- **Plain baseline** — The project owner found Decidra faster to verify in **5/5 pairs** (q01, q05, q09, q13 and q17). Each retained finding linked to a source snippet. The same Gemini model answered the same questions without search or citations in the plain condition. This was one reviewer’s judgment of verification effort. No verification times were recorded.
  - **q01** — The reviewer flagged the plain answer’s advice to wait for Next.js 15.1 as outdated. Decidra cited the maintenance status of Next.js 13 and 14 at the time of the run.
  - **q09 and q17** — The plain answers gave numbers or thresholds without sources, leaving the reviewer to look them up.
  - **q13** — The reviewer found the plain answer overconfident. Decidra reported medium confidence and included Prisma’s official documentation and release notes.
  - Plain checkpoints omit timestamps and prior errors, so retry dates and counts are unknown.

### Reproducing the evaluation

- Run `npm run eval -- --dry-run` for offline fixtures. This exercises the pipeline with synthetic HTTP responses under `evals/dry-run/`. No credentials or network required.
- For a live run, supply only terminal-session variables. The evaluator does not load environment files. The following PowerShell commands prompt privately and clear the process variables afterwards. Run them from the repository root in a fresh terminal.

```powershell
try {
  $env:GEMINI_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'Gemini' -AsSecureString)).Password
  $env:TAVILY_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'Tavily' -AsSecureString)).Password
  npm.cmd run eval
} finally {
  Remove-Item Env:GEMINI_API_KEY, Env:TAVILY_API_KEY -ErrorAction SilentlyContinue
}
```

- Runs execute sequentially. After quota resets, repeat the same commands to resume. Normal resume skips all saved attempts. To retry failed briefs and missing answers, use `npm.cmd run eval -- --retry-failed` in the block above. Successful and partial briefs and saved plain answers stay untouched. The summary counts the latest outcome per ID, retains previous failure dates, stages and codes in `previousFailures`, and lists `issues` and `pendingPlain` separately. If the summary cannot be written, check the safe console error code. Use `npm run eval -- --force` only for a full new run. It archives previous results. Use a fresh run after changing research behavior.
- Inspect ignored `evals/results/summary.json` and each question's JSON. Copy `claims.blank.json` and `comparison.blank.json` before filling them in because the runner regenerates templates. Review evidence independently, then answer which side was faster to verify and why. The comparison uses the first fixed question in each category. Keep raw files private.
- State rates use saved attempts, including failures. Remaining questions are separate. Citation resolution counts retained reason and risk IDs against that run's sources. Primary share counts official-doc and release-note classifications plus a conservative [GitHub repository list](evals/report.ts) over all returned sources. These are proxies for authority. Unsupported rate divides flags by retained findings plus flags. Reviewer-only flags are separate. Timing reports sample counts, completed stage medians and the slowest available brief. Missing denominators produce null. Gemini cost applies only to free-tier model use and excludes Tavily.
- See [portfolio bullets](docs/resume.md) for a shorter summary.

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
- `tests/` contains the offline suite. `evals/` contains the benchmark runner, fixture transport and reporting code.
- `docs/` contains the [PRD](docs/PRD.md) and [architecture notes](docs/architecture.md).

## Roadmap

- [x] 1. Restructure, scaffold and verify the first Vercel deployment
- [x] 2. Define models and rank structured search results
- [x] 3. Generate cited briefs and Markdown
- [x] 4. Verify citations and flag unsupported claims
- [x] 5. Stream research progress and terminal states
- [x] 6. Build the decision brief interface
- [x] 7. Enable keyless demo, API-only BYOK, safety controls and accessibility checks
- [x] 8. Implement the evaluation runner and launch documentation
- [x] Save live briefs and plain-model answers
- [x] Complete owner review of sampled claims
- [x] Complete the plain-model comparison review
