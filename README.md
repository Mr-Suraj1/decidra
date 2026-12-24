# Decidra

**Make the call. Check the evidence.**

Decidra helps engineers decide whether to migrate, adopt a library, or change their stack. It searches the web and writes a decision brief with a recommendation, cited reasons, risks, and the conditions that would change the answer.

**[Try Decidra](https://decidra-sooty.vercel.app/app)** · [Watch the walkthrough](https://decidra-sooty.vercel.app/#how-it-works) · [Evaluation](#evaluation) · [Run locally](#run-locally) · [Research API](#research-api)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brief-dark.png">
  <img src="docs/brief-light.png" alt="Decidra comparing MongoDB and PostgreSQL for invoice reporting, with a recommendation and numbered citations." width="100%">
</picture>

*Saved benchmark brief q10, replayed in the app. [See the source behind citation S3](docs/citation.png).*

## Try a decision

> Should we replace MongoDB with PostgreSQL for invoice reporting?

1. Open the [public demo](https://decidra-sooty.vercel.app/app). Enter a question or pick an example to fill the composer. No account or API key is required.
2. Use **Add context** to describe constraints and alternatives. Press **Enter** to run or **Shift+Enter** for a new line.
3. Select a citation like `[S3]` to inspect the source, then check **Flagged claims** for evidence gaps. Open the original article before relying on a critical finding.
4. Ask a follow-up such as *“What if we can’t pause writes during migration?”* Earlier briefs stay in the thread. Copy, share, or download any brief as Markdown.

The demo uses shared free-tier quotas. If a provider is unavailable, you can still explore the [saved walkthrough](https://decidra-sooty.vercel.app/#how-it-works). Keep private code, customer data, and secrets out of questions and context.

## Decidra on mobile

<p align="center">
  <a href="docs/mobile-landing.png"><img src="docs/mobile-landing.png" width="31%" alt="Decidra landing page with Start a decision and the interactive walkthrough"></a>
  <a href="docs/mobile-brief.png"><img src="docs/mobile-brief.png" width="31%" alt="Dark mode decision brief recommending PostgreSQL for invoice reporting, with citation S3"></a>
  <a href="docs/mobile-sources.png"><img src="docs/mobile-sources.png" width="31%" alt="Sources panel highlighting the blog post cited as S3"></a>
</p>

*From the landing page to the recommendation and its evidence. Tap any screenshot to see it at full size.*

## How it works

Decidra runs as one Next.js App Router application on Vercel, built with React, TypeScript, Tailwind CSS, and Zod. Each research request owns a [three-stage pipeline](lib/research/pipeline.ts). Progress streams back to the browser as newline-delimited JSON.

1. **[Search](lib/research/search.ts)** — Tavily returns web results. Decidra normalizes URLs, removes duplicates, ranks the results, and assigns source IDs. Fewer than five usable sources stops the run.
2. **[Draft](lib/research/synthesis.ts)** — Gemini receives the question, constraints, options, and source snippets. Zod validates the structured brief.
3. **[Verify](lib/research/verification.ts)** — Code checks the citation IDs on reasons and risks. A separate model pass compares findings with the cited snippets. Unsupported or overstated findings move to **Flagged claims**. If review is unavailable, the brief carries a warning.

The [browser intent check](components/intent.ts) handles recognized greetings, help requests, and simple explainers locally. It uses rules and can misclassify ambiguous questions. Including a decision signal like *should we adopt* or *A vs B* helps.

[Architecture notes](docs/architecture.md) · [Product requirements](docs/PRD.md) · [Offline tests](tests/)

## Evaluation

**22 December 2026 UTC · `gemini-3.5-flash-lite` · [20 live questions](evals/topics.json)**

- **20/20** questions produced successful briefs after retries. Median end-to-end pipeline time was **6.183 seconds**.
- **135/135** retained citations resolved to a source in the same brief. This measures whether the reference exists.
- **36/40** sampled findings (90%) had full support in the cited evidence, **4/40** had partial support, and **0/40** were unsupported in the project owner’s review.
- **5/5** paired answers were judged faster to verify with Decidra than with plain Gemini. One person made this comparison without a timer.

> **The main weakness is source quality.** Only **6/199 sources (3.02%)** met the [primary-source rule](evals/report.ts). Library comparisons and infrastructure questions returned zero primary sources. A snippet can support a claim even when its publisher is a secondary source. The review did not establish independent factual accuracy.

<details>
<summary>Source quality by category, reviewer flags, and sampled findings</summary>

The benchmark counts repeated sources across questions. The primary-source rule includes official documentation, release notes, and a conservative list of GitHub repositories.

- Framework migration — 1/40 (2.5%)
- **Library comparison — 0/40 (0%)**
- Database/stack adoption — 2/39 (5.13%)
- Production suitability — 3/40 (7.5%)
- **Infrastructure/operations — 0/40 (0%)**

- **Automated reviewer flags** — 2/87 findings (2.30%) flagged as unsupported across 20/20 reviewed briefs. The denominator includes 85 retained reasons and risks plus both flags.

The owner checked the first and last cited findings in each successful brief. This sampling method can favor the first reason and last risk. The four partly supported findings were q02 finding 1, q04 finding 1, q08 finding 2, and q16 finding 2.

</details>

<details>
<summary>Run outcomes, latency, and free-tier cost</summary>

The [evaluator](evals/run-eval.ts) calls the pipeline directly. Metrics use the latest saved checkpoint per question, cross-checked against `evals/results/summary.json`. Timings exclude earlier attempts, browser and route overhead, and delays between questions.

- **Outcomes** — 20/20 successful, 0/20 partial, 0/20 failed. Earlier synthesis attempts for q02 and q07 recorded `provider_unavailable`. Both succeeded on retry.
- **Latency** — median and minimum–maximum in seconds, measured separately for each stage and end to end.
  - Search (20/20) — 1.033 s (0.494–1.912)
  - Synthesis (20/20) — 3.089 s (1.769–15.727)
  - Verification (20/20) — 1.825 s (0.907–7.635)
  - Total (20/20) — 6.183 s (3.714–19.800)
- **Gemini free tier** — $0 per brief recorded for 20/20 briefs. The evaluator assigns this value under free-tier assumptions. It excludes Tavily and does not measure billing or predict paid pricing.

</details>

<details>
<summary>What made the five pairs easier to verify?</summary>

The project owner compared q01, q05, q09, q13, and q17 with answers from the same model without search or citations. The cited snippets made it easier to inspect the basis for each finding.

- **q01** — The reviewer flagged the plain answer’s advice to wait for Next.js 15.1 as outdated. Decidra cited the maintenance status of Next.js 13 and 14 at the time of the run.
- **q09 and q17** — The plain answers gave numbers or thresholds without sources, leaving the reviewer to look them up.
- **q13** — The reviewer found the plain answer overconfident. Decidra reported medium confidence and included Prisma’s official documentation and release notes.
- Plain checkpoints omit timestamps and prior errors, so retry dates and counts are unknown.

</details>

## Run locally

Use Node.js 22.24 or a compatible newer LTS release and npm.

```sh
git clone https://github.com/Mr-Suraj1/decidra.git
cd decidra
npm ci
npm run dev
```

Open [the app](http://127.0.0.1:3000/app) or check [server health](http://127.0.0.1:3000/api/health). You can explore the landing page, try local greetings, and run the offline tests without provider credentials.

For live research, create a git-ignored `.env.local` in the project root. Set `DECIDRA_LOCAL_KEYS=1` and add `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) and `TAVILY_API_KEY` from [Tavily](https://app.tavily.com/). Restart the dev server. Local credentials work only for same-origin loopback requests in development outside Vercel.

```sh
npm run lint
npm test
npm run build
npm start
```

<details>
<summary>Reproduce the benchmark or resume an interrupted run</summary>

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

- Runs execute sequentially. After quota resets, repeat the same commands to resume. Normal resume skips all saved attempts. To retry failed briefs and missing answers, use `npm.cmd run eval -- --retry-failed` in the block above. Successful and partial briefs and saved plain answers stay untouched. The summary counts the latest outcome per ID, retains previous failure dates, stages and codes in `previousFailures`, and lists `issues` and `pendingPlain` separately. If the summary cannot be written, check the safe console error code.
- Inspect ignored `evals/results/summary.json` and each question's JSON. Copy `claims.blank.json` and `comparison.blank.json` before filling them in because the runner regenerates templates. Review evidence independently, then answer which side was faster to verify and why. The comparison uses the first fixed question in each category. Keep raw files private.

</details>

## Privacy and history

- **In your browser** — [Local history](components/chat.ts) keeps up to 30 research conversations, including questions, briefs, and sources. Small-talk-only threads stay out of history. **New decision** starts a fresh thread. Delete individual conversations or use **Clear all history** to remove saved chats.
- **On follow-up** — The app adds the previous research question and a short excerpt of its recommendation to your typed context, up to 2,000 characters combined. The full conversation stays in the browser. Sharing sends the brief text or copies it to the clipboard.
- **At the providers** — Tavily receives the question and options. The selected model receives those inputs, context, and source snippets. [Google may use free-tier inputs and outputs to improve its products](https://aistudio.google.com/docs/terms).

## Research API

[`GET /api/health`](app/api/health/route.ts) returns the app name, status, and version. It does not test provider availability.

[`POST /api/research`](app/api/research/route.ts) accepts JSON. Only `question` is required.

```json
{
  "question": "Should we replace MongoDB with PostgreSQL for invoice reporting?",
  "context": "We need monthly reports and cannot pause writes.",
  "options": ["MongoDB", "PostgreSQL"]
}
```

Read `application/x-ndjson` one JSON object per line. A stream begins with `run_started`. Each stage emits `stage_started` and, on completion, `stage_completed`. Search emits `sources_found` before synthesis. A `brief_ready` event includes the brief and its Markdown.

- `run_completed` reports `success` or `partial`. Partial results include a reason when review is unavailable or no supported reasons remain.
- `run_failed` reports `failed`, the stage, code and safe message. Fewer than five sources ends the run with the available sources attached.

Check the terminal event even when HTTP returns 200. The internal deadline is 120 seconds. Disconnecting requests cancellation.

<details>
<summary>Authentication, limits, and cost estimates</summary>

The public UI uses the owner’s server credentials. API clients can omit key headers when shared Gemini access is enabled, or supply both `x-tavily-key` and a model key. Sending any key header disables shared credentials for that request.

- Gemini (`gemini-3.5-flash-lite`) uses `x-gemini-key`. Set `x-model-provider` to `gemini` or omit it.
- OpenAI (`gpt-5.4-mini`) uses `x-openai-key` and requires `x-model-provider: openai`.

OpenAI always requires BYOK. Limits are 300 characters for the question, 2,000 for context, five options of 60 characters each and 512 characters per key. Invalid providers, invalid input and missing keys return HTTP 400. Bodies over 16 KiB return 413.

The terminal event estimates OpenAI cost from reported token usage. Gemini estimates assume the free tier. Paid Gemini usage and Tavily charges are excluded.

</details>

## Deploy to Vercel

Import your fork as a Next.js project with the directory containing `package.json` as the root. Set `GEMINI_API_KEY` and `TAVILY_API_KEY` for **Production** only. Enable Vercel system variables so `VERCEL_ENV=production` is available. Leave `DECIDRA_LOCAL_KEYS` unset. Never give provider keys a `NEXT_PUBLIC_` prefix.

Redeploy and check `/`, `/app`, and `/api/health`. Preview deployments do not serve shared keys. Remove either key and redeploy to disable shared research.

**Quota risk** — Anyone can consume the shared quota. Keep billing and automatic upgrades disabled if you want to avoid charges. The [IP limiter](lib/rate-limit.ts) allows a burst of five runs and restores one token every two minutes. HTTP 429 includes `Retry-After` in seconds. The browser also limits each page session to ten accepted runs, including retries. Cold starts, separate instances, and page refreshes limit these safeguards.
