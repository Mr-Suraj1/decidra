# Decidra · portfolio project

- Built a Next.js and TypeScript application that streams technical decision briefs, links findings to numbered sources and exports Markdown. Evidence in [Home](../components/Home.tsx) and [the streaming API](../app/api/research/route.ts).
- Implemented Tavily evidence ranking, schema-validated Gemini and OpenAI adapters and a two-step citation check combining source-ID validation with snippet review. See [research modules](../lib/research/).
- Added server-side credential isolation, request validation, per-instance throttling and cancellation for a public keyless demo. See [architecture](architecture.md).
- Built a resumable [evaluation harness](../evals/report.ts) and ran the [live benchmark](../README.md#evaluation) (2026-12-22 UTC · `gemini-3.5-flash-lite` · n=20 live questions). Generated 20/20 briefs with 6.183 s median end-to-end latency and saved 5/5 plain-model answers.
- Checked 135/135 citation references against their briefs’ source lists and reviewed two cited findings per brief (2026-12-22 UTC · `gemini-3.5-flash-lite` · n=20 live questions). All references resolved. Human review rated 36/40 sampled findings fully supported (90%), 4/40 partly supported (10%) and 0/40 unsupported (0%).
- Compared Decidra with the same Gemini model answering without search or citations. In an untimed self-review, I found Decidra faster to verify in 5/5 pairs because each finding linked to a source snippet.
- Identified weak primary-source coverage in the same benchmark. Only 6/199 sources (3.02%) met the [primary-source rule](../evals/report.ts), including 0/40 for library comparison and 0/40 for infrastructure/operations. Claim support alone does not establish source authority.
