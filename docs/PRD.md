# Decidra — Product Requirements Document (PRD)

- **Version:** 1.2
- **Date:** 20 December 2026
- **Owner:** Suraj
- **Status:** Approved direction — Next.js full-stack on Vercel
- **Tagline:** Technical decisions, backed by sources you can check.
- **One-line pitch:** Source-backed technical decision briefs for developers. Every claim cited, every unsupported claim flagged.
- **Name note:** Renamed from ResearchMind to **Decidra** (owner decision, 20 Dec 2026). An unrelated AI decision app already uses this name; the owner accepted that because Decidra is a portfolio project, not a commercial launch. Revisit the name before any public/commercial release.

### Changelog

- **22 December 2026 · Keyless UI.** The public page runs on the owner's Gemini and Tavily quota. No key fields, passcode or model selector. BYOK and OpenAI remain available through the API only. The owner accepts that quota exhaustion can stop all UI runs until reset.

- **Session 7 (owner decision).** The public production demo may spend the owner's Gemini and Tavily quota without a passcode. Anyone can exhaust the shared allowance. API clients can supply a complete pair of keys. This supersedes the original BYOK-only cost assumption.

- **Session 6.5:** Gemini 3.5 Flash-Lite is now the default for synthesis and review. The owner's OpenAI credits ran out, and a free-tier key lowers the barrier for visitors. OpenAI remains optional. API clients supply their selected model key and a Tavily key.

- **v1.2 (20 Dec 2026):** Project renamed ResearchMind → **Decidra** with tagline "Technical decisions, backed by sources you can check." Portfolio project; name collision accepted by owner (see Name note above).
- **v1.1 (20 Dec 2026):** UI/hosting decision changed from Streamlit to **Next.js full-stack on Vercel** (owner decision). Reason: Streamlit Community Cloud apps sleep after ~12 hours without traffic and show visitors a wake-up screen, and the UI cannot reach product quality. With Next.js API routes there is no separate server to sleep, the UI is fully custom, and hosting stays free. The pipeline moves from Python/LangChain to TypeScript with direct provider API calls. Plan grows from 7 sessions / 12–15 hours to 8 sessions / 15–18 hours.
- **v1.0 (20 Dec 2026):** Initial PRD. Narrowed the product from generic multi-agent research to source-backed technical decision briefs.

---

## 1. Product summary

Decidra helps a developer make a technical decision — for example, whether to migrate a framework version, choose between two libraries, or adopt a new tool — by producing a short research brief in which every factual claim is tied to a verifiable source.

It is **not** a general-purpose research or essay-writing tool. Its value is not that an AI writes a report; its value is that the user can check, claim by claim, whether the report deserves to be trusted.

## 2. Problem

Making a technical decision today means one of two bad options:

- **Manual research:** Reading official docs, release notes, GitHub issues, and blogs for hours, then stitching the findings together yourself.
- **Asking a general AI chatbot:** Getting a fast, confident answer with no reliable way to tell which parts are true, which are outdated, and which were invented.

The missing piece is a fast first draft **with an evidence trail**: a recommendation, the reasons behind it, the risks, and a source behind every claim that the user can open and verify in one click.

## 3. Target user

- **Primary:** Individual developers and final-year engineering students making stack, library, or migration decisions for their own projects.
- **Secondary:** Small teams (2–10 people) that want a lightweight decision record before adopting or upgrading a technology.
- **Not the target:** General consumers, students writing essays/homework, news readers, or enterprises needing compliance-grade research.

## 4. Goals and non-goals

### Goals

- Produce a decision brief (recommendation, reasons, risks, next steps) from one question plus optional context.
- Tie every factual claim to a numbered source record (S1, S2, S3…) with a real, openable URL.
- Flag claims that no source supports instead of hiding them.
- Prefer primary sources: official documentation, release notes/changelogs, and official GitHub repositories over blogs and aggregators.
- Make failures recoverable: a failed run ends in a clear state with an explicit retry, never a stuck session or a silent repeat.
- The public demo must open instantly at any hour — no sleep/wake screen — and supports a shared Gemini allowance and API-only personal credentials.
- Look and feel like a real product, not a prototype dashboard.
- Be reproducible: a new person can install, run, and deploy it from the README alone.

### Non-goals (explicitly out of scope for this version)

- Research on arbitrary non-technical topics.
- User accounts, saved history, payments, or team workspaces.
- A separate backend service (FastAPI or otherwise) or a second deployment.
- Automated multi-round revision loops or "agent swarms."
- Scraping arbitrary URLs supplied by the model or the user.
- Competing with Perplexity / ChatGPT Deep Research as a general product. This is a portfolio-grade, narrow tool.

## 5. User stories

1. As a developer, I enter a decision question and my current context, and I get a recommendation I can act on, not just a summary.
2. As a developer, I can click from any claim in the brief to the exact source that supports it.
3. As a developer, I can see which claims the system could not support, so I know what not to trust.
4. As a developer, I can download the brief as Markdown and keep it as a decision record in my repo.
5. As a visitor to the public demo, the page loads instantly whenever I open it, and I can try the tool without entering keys without creating an account.
6. As the owner, I can prove quality with numbers: citation resolution rate, claim-support rate, latency, and cost per brief.

## 6. Core user flow

1. User opens the Decidra web app (Next.js on Vercel).
2. User enters:
   - **Decision question** (required), e.g. "Should we migrate from Next.js 14 to Next.js 15 now?"
   - **Context** (optional): current stack, project size, deadline, constraints.
   - **Options to compare** (optional): e.g. "Stay on 14" vs "Migrate to 15."
   - The UI automatically uses server credentials.
3. User clicks **Generate Decision Brief**.
4. The UI shows real stage progress streamed from the server: Searching sources → Building evidence → Writing brief → Verifying citations. Sources appear in a side panel as soon as they are collected.
5. The brief appears with sources listed, unsupported claims flagged, and a Markdown download button.
6. If anything fails, the UI shows what failed, keeps any completed stage output visible, and offers an explicit **Retry** button. It never reruns on its own.

## 7. Output specification — the decision brief

Every brief must contain these sections, in this order:

- **Recommendation:** One clear decision in 1–3 lines, with a confidence level (High / Medium / Low) and why.
- **Key reasons:** The main findings behind the recommendation. Each finding carries at least one source ID, e.g. `[S2]`.
- **Risks and trade-offs:** Breaking changes, migration effort, known issues — each with source IDs.
- **What would change this recommendation:** Conditions under which the opposite decision would be better.
- **Suggested next steps:** Concrete actions (e.g. "Upgrade on a branch, run tests, check these three APIs").
- **Unsupported claims:** Anything the model wanted to say that no source supports, clearly flagged. This section may be empty; it may never be silently merged into the findings.
- **Sources:** Numbered list — ID, title, URL, source type (official docs / release notes / GitHub / blog / other), and date if available.

## 8. Functional requirements

- **FR1 — Input validation:** Blank or whitespace-only questions are rejected with a clear message, on both client and server. Question and context have sensible length limits.
- **FR2 — Structured search:** Search returns structured source records (ID, title, URL, snippet, source type), not model prose. Minimum 5 candidate sources per run; if fewer are found, the brief must say evidence is insufficient instead of inventing findings.
- **FR3 — Source ranking:** Primary sources (official docs, changelogs, official repos) are ranked above blogs/aggregators, and the brief prefers citing them.
- **FR4 — Evidence-based synthesis:** The writing stage receives only the structured source records and the user's question/context. It must return findings in a structured (schema-validated) format where each finding lists its source IDs.
- **FR5 — Citation verification in code:** After synthesis, deterministic code (not the model) checks that every cited source ID exists. Findings citing non-existent IDs are moved to "Unsupported claims."
- **FR6 — Reviewer with evidence:** The review stage receives the same source records as the writer and checks whether findings actually follow from the cited snippets. It flags mismatches; it does not produce a numeric score.
- **FR7 — One pipeline, streamed:** A single pipeline module runs the stages and streams progress events to the UI over the API route. There is exactly one implementation of the workflow.
- **FR8 — Terminal states:** Every run ends as Success, Partial (some stages completed), or Failed, with the reason shown. Retry is always user-triggered.
- **FR9 — Markdown export:** The full brief, including sources and unsupported claims, downloads as a `.md` file.
- **FR10 — Public demo and BYOK.** On Vercel production only, keyless Gemini runs use the server's GEMINI_API_KEY and TAVILY_API_KEY when both exist. The owner configures these privately. Never send shared secrets to the browser, log them or commit them. API clients can supply a complete key pair via HTTPS headers. OpenAI requires this.
- **FR11 — Cost and latency visibility:** Each run reports time taken and, where the provider allows, a token/cost estimate.

## 9. Technical architecture (decided)

**Stack: Next.js (App Router, TypeScript) full-stack, deployed on Vercel. No separate backend.**

Why this stack:

- **No sleep mode:** There is no always-on server. The page is served instantly and API routes run on demand per request, so the demo never shows a wake-up screen. (Streamlit Community Cloud sleeps after ~12 hours idle; free backends such as Render sleep after 15 minutes — both rejected for this reason.)
- **Long runs fit:** A research run takes roughly 30–90 seconds. Vercel Hobby functions can run up to 300 seconds, and progress is streamed to the UI so the user sees each stage complete.
- **Product-quality UI:** Fully custom React UI — sources side panel, claim-level citation chips, unsupported claims visually distinct.
- **Simpler pipeline:** The workflow is API calls plus validation logic. Direct Tavily + Gemini or OpenAI calls with schema-validated structured output replace LangChain; less dependency surface, easier tests.
- **Owner's existing skills:** Next.js + Vercel is already the owner's proven stack (Invoflow, DeflectAI). Python/FastAPI is already showcased in those projects, so nothing is lost portfolio-wise.

### Pipeline stages

Four stages of one deterministic workflow — the product will not claim they are "four specialized agents."

1. **Search:** Query Tavily with the decision question (plus option names if given). Collect structured source records. No model decides what evidence exists.
2. **Evidence building:** Deduplicate sources, classify source type, rank primary sources first, assign stable IDs (S1…Sn).
3. **Synthesis:** The model writes the brief from the evidence records only, returning schema-validated structured output (findings + source IDs per finding).
4. **Verification:** Code validates citation IDs; the reviewer model checks claim–source alignment and flags unsupported or overstated findings.

Design principles:

- The model never invents the evidence list; it only reasons over evidence the system collected.
- Anything that can be checked by code is checked by code, not by asking the model nicely.
- No arbitrary URL fetching in this version (removes the SSRF risk found in the audit). Deeper page extraction may return later only with destination validation, redirect control, content-type checks, and a byte cap.
- Internal run deadline (~120 seconds) sits well inside the platform limit; every provider call has its own timeout and bounded retries (max 2 per stage).

### API design

- `POST /api/research` — accepts question, context, options; BYOK keys arrive in request headers (`x-gemini-key` or `x-openai-key`, plus `x-tavily-key`, with `x-model-provider` defaulting to Gemini) so they never appear in URLs or logs. Responds with a streamed sequence of events: `stage_started`, `sources_found`, `stage_completed`, `brief_ready`, `run_failed` (each with a small JSON payload). The route declares `maxDuration = 300`.
- `GET /api/health` — returns app status and version; used for uptime checks and README badge.
- Local development may read keys from `.env.local` instead of BYOK headers; `.env.example` contains placeholders only.

## 10. Data models (core contracts, Zod schemas)

- **SourceRecord:** `id` (S1…), `title`, `url`, `snippet`, `sourceType`, `publishedDate` (optional).
- **Finding:** `text`, `sourceIds` (list), `supported` (bool, set by verification).
- **DecisionBrief:** `question`, `context`, `recommendation`, `confidence`, `reasons` (findings), `risks` (findings), `changeConditions`, `nextSteps`, `unsupportedClaims`, `sources`.
- **RunEvent / RunResult:** `status` (success / partial / failed), `stageReached`, `brief` (optional), `error` (optional, user-safe message), `latencySeconds`, `costEstimate` (optional).

All provider responses and model outputs are parsed through these schemas; anything that fails validation becomes a typed, user-safe error — never a crash page.

## 11. Reliability, security, and cost requirements

- Missing or invalid API keys produce a clear in-app message, never a traceback or a blank page.
- Every provider call has a timeout; the whole run has a deadline; retries per stage are bounded (max 2) and visible in the progress UI.
- Model/search output is rendered as sanitized Markdown/React components — raw HTML from model output is never injected into the page.
- The page sends no keys. API-only credentials are used for the request and never persisted or logged by the app.
- No secrets in logs; user questions and source text are not logged by default.
- Basic abuse controls on the API route: request size limits, per-IP rate limiting (best-effort in serverless), and a per-session run limit in the UI. Both modes share a per-instance IP bucket of five runs refilling over ten minutes and a ten-run page limit. These do not cap total spend.
- Dependencies pinned via lockfile; the app must build cleanly (`next build`) and deploy to Vercel from the README alone.

## 12. UX requirements

- One screen, one job: question in, brief out. A short hero line explains the product; no landing-page clutter.
- Progress reflects real streamed stage events, including failed/skipped states. Sources appear as soon as they are found, before the brief is written.
- Example questions are real clickable buttons that fill the form.
- Citation chips in the brief scroll to / highlight the matching source in the side panel. Unsupported claims are visually distinct (warning style).
- Show provider privacy information without collecting credentials.
- Fully usable on mobile; form, progress, and download work by keyboard; status changes are announced to screen readers.

## 13. Evaluation plan (how we prove it is good)

- **Benchmark set:** 20 representative technical decision questions (migrations, library choices, tool adoption), fixed in `evals/topics.json`.
- **Metrics per run:** citation resolution rate (cited IDs that exist — target 100%), claim-support rate (sampled findings a human confirms the source supports — target ≥ 90%), primary-source share, latency, cost per brief.
- **Failure fixtures:** no search results, provider timeout, invalid key, empty evidence — all must end in a clear terminal state.
- **Baseline comparison:** For five fixed questions covering all categories, note what a plain chatbot answer gives vs. the brief — specifically, can the user verify claims faster with Decidra? If not, the product has failed its purpose.

## 14. Project restructure

**Yes, a restructure is needed — from a Python prototype layout to a Next.js app.** The current tree (`legacy/` Streamlit app + empty `frontend/` + unwired `backend/`) is archived, not extended. Before restructuring, tag the current state in git (e.g. `v0-streamlit-prototype`) so the old code remains reachable.

### Proposed structure

```text
Decidra/
├── README.md                    # What it is, live demo, setup, architecture, eval results
├── package.json                 # Scripts: dev, build, test, eval
├── package-lock.json            # Pinned dependencies
├── .env.example                 # Placeholder keys for local dev only
├── next.config.ts
├── app/
│   ├── layout.tsx
│   ├── page.tsx                 # Main screen: form + progress + brief
│   └── api/
│       ├── research/route.ts    # POST — runs pipeline, streams progress events
│       └── health/route.ts      # GET — status/version
├── components/
│   ├── QuestionForm.tsx         # Question, context, options, examples
│   ├── ProgressSteps.tsx        # Live stage progress
│   ├── BriefView.tsx            # Recommendation, reasons, risks, next steps
│   ├── SourceList.tsx           # Side panel of sources (S1…Sn)
│   └── UnsupportedClaims.tsx    # Flagged claims, warning style
├── lib/
│   └── research/
│       ├── models.ts            # Zod schemas: SourceRecord, Finding, DecisionBrief
│       ├── search.ts            # Tavily → structured SourceRecords, ranking, dedupe
│       ├── synthesis.ts         # Evidence → structured brief (model call)
│       ├── verification.ts      # Citation ID checks + reviewer pass
│       ├── pipeline.ts          # The one runner; emits stage events, terminal states
│       ├── rendering.ts         # Brief → Markdown export
│       ├── providers.ts         # OpenAI/Tavily clients, timeouts, bounded retries
│       └── errors.ts            # Typed, user-safe errors
├── tests/
│   ├── pipeline.test.ts         # Success, partial, failure fixtures (mocked providers)
│   ├── verification.test.ts     # Citation validation, unsupported flagging
│   └── search.test.ts           # Source record building, ranking, dedupe
├── evals/
│   ├── topics.json              # 20 benchmark decision questions
│   └── run-eval.ts              # Produces metrics report
└── docs/
    ├── PRD.md                   # This document
    └── architecture.md          # Pipeline diagram + design decisions
```

### Migration mapping (old → new)

- `legacy/app.py` (Streamlit UI) → replaced by `app/page.tsx` + `components/` (new UI, not a port)
- `legacy/pipeline.py` → `lib/research/pipeline.ts` (same stage logic, TypeScript, streamed events)
- `legacy/agents.py` → split into `synthesis.ts` + `verification.ts` (prompts reused and tightened; "agent" framing dropped; LangChain dropped)
- `legacy/tools.py` → `search.ts` (Tavily part kept; arbitrary scraper removed)
- `backend/app/schemas.py` → ideas reused in `models.ts` as Zod schemas; the rest of `backend/` is deleted
- `frontend/` (empty) → deleted; the Next.js app *is* the frontend and backend
- `requirements.txt`, Python `__pycache__` → deleted after the git tag archive

### Restructure rules

- Archive first (git tag), then restructure. Nothing is lost; nothing old stays in the working tree to confuse.
- One pipeline module, one API route, one UI. If a second implementation of the workflow ever appears, that is a bug.
- Nothing enters the tree without a user-facing reason (no scaffold for hypothetical future services).

## 15. Implementation plan (8 sessions, ~15–18 hours total)

Time-boxed to protect GATE preparation: one session at a time, alternate days, or after the exam. Each session ends with something demonstrable, ideally deployed.

- **Session 1 — Scaffold + restructure + first deploy.** Tag old code, create Next.js TypeScript app in the Section 14 layout, README skeleton, `.env.example`, health route. Deploy to Vercel immediately. *Done when:* the live URL loads instantly and a clean clone runs from the README alone.
- **Session 2 — Models + structured search.** Zod schemas; Tavily integration returning `SourceRecord`s with IDs, source-type classification, dedupe, primary-source ranking. Unit tests with fixtures. *Done when:* a test question returns a ranked evidence list and no model prose exists anywhere in the flow.
- **Session 3 — Cited synthesis.** Model call with schema-validated structured output; brief assembled in the Section 7 format; Markdown rendering. *Done when:* every finding in a sample brief carries source IDs and the Markdown export matches the on-screen brief.
- **Session 4 — Verification.** Code-level citation validation, unsupported-claim flagging, reviewer pass with evidence, insufficient-evidence outcome. *Done when:* a deliberately fake citation in a test fixture is caught and flagged.
- **Session 5 — Pipeline API + streaming + terminal states.** `/api/research` streams stage events; timeouts, bounded retries, run deadline; success/partial/failed states; explicit retry semantics. *Done when:* killing a provider mid-run produces a clear failed/partial event stream and never auto-reruns.
- **Session 6 — Product UI.** Question form with examples, live progress, sources side panel, citation chips linked to sources, unsupported-claim styling, Markdown download. *Done when:* the full flow works end-to-end on the deployed URL and looks like a product, not a prototype.
- **Session 7 — BYOK + safety + polish.** Keyless page and API-only BYOK, input limits, rate limiting, sanitized rendering, mobile/keyboard/screen-reader check. *Done when:* the page runs on shared credentials and API clients may use personal keys without exposing or combining them.
- **Session 8 — Evals + launch polish.** 20-question benchmark run, metrics recorded in README, architecture doc, demo GIF/video, resume bullets. *Done when:* README shows real numbers (citation resolution, claim support, latency, cost) from the benchmark.

## 16. Definition of done

- A new user can open the live demo at any hour (no wake screen), enter a technical decision question, watch real progress, read a brief whose claims link to sources, see unsupported claims flagged, and download the Markdown — without help.
- Citation resolution is 100% on the benchmark; human-checked claim support is ≥ 90% on sampled findings.
- All failure fixtures reach a clear terminal state; retry is always explicit.
- A second person can clone, run locally, and deploy to Vercel from the README alone.
- Total effort stayed within the 15–18 hour time-box.

## 17. Risks and kill criteria

- **Risk:** Search snippets alone may be too thin for good findings. *Mitigation:* prefer primary sources; if quality is still weak, add constrained fetching of allowlisted official-doc domains only — never arbitrary URLs.
- **Risk:** The brief may not beat a plain chatbot answer in usefulness. *Mitigation:* the Session 8 baseline comparison decides this honestly.
- **Risk:** Scope creep (accounts, history, extra services) eats GATE time. *Mitigation:* non-goals in Section 4 are binding until the definition of done is met.
- **Risk:** Serverless limits (function duration, payload size) bite on slow provider days. *Mitigation:* internal 120-second deadline, streamed progress, partial-result state instead of total failure.
- **Kill criteria:** If the time-box ends and claim support is still below target, or the baseline comparison shows no verification advantage, stop, write up what was learned, and move on. The learning still counts for the portfolio.

## 18. Decision log

Decided (owner-approved, 20 Dec 2026):

1. **Niche:** Technical decision briefs for developers are the product's one job.
2. **UI + hosting:** Next.js full-stack on Vercel. Streamlit rejected (sleep mode, prototype-grade UI). Separate FastAPI backend rejected (free hosts sleep; paid always-on adds cost and a second deployment).
3. **Shared demo + BYOK.** Owner accepts shared quota exhaustion. No login or passcode is required. Removing the shared credentials and redeploying disables UI generation while API-only BYOK remains available.
4. **Scraper:** Arbitrary URL scraping removed for this version (security risk, low value vs. structured search).
5. **Language/framework:** TypeScript end-to-end; LangChain dropped in favour of direct provider calls with schema-validated output.

Still open:

6. **Schedule:** Alternate-day sessions now, or full sprint after GATE (6 Feb 2027)? Recommendation: Sessions 1–2 now if time permits, the rest after GATE.
