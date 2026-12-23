# Decidra · portfolio project

- Built a Next.js and TypeScript application that streams technical decision briefs, links findings to numbered sources and exports Markdown. Evidence in [Home](../components/Home.tsx) and [the streaming API](../app/api/research/route.ts).
- Implemented Tavily evidence ranking, schema-validated Gemini and OpenAI adapters and a two-step citation check combining source-ID validation with snippet review. See [research modules](../lib/research/).
- Added server-side credential isolation, request validation, per-instance throttling and cancellation for a public keyless demo. See [architecture](architecture.md).
- Built a resumable [evaluation harness](../evals/report.ts) and ran the [live benchmark](../README.md#evaluation) (2026-12-22 UTC · `gemini-3.5-flash-lite` · n=20 live questions). Generated 20/20 briefs with 6.183 s median end-to-end latency and saved 5/5 plain-model answers.
- Checked citations against each brief’s own source list (2026-12-22 UTC · `gemini-3.5-flash-lite` · n=20 live questions). All 135/135 citation references resolved. Only 6/199 sources met the primary-source rule. Claim support remains Not Verified (human check pending).
