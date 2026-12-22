# Decidra · portfolio project

- Built a Next.js and TypeScript application that streams technical decision briefs, links findings to numbered sources and exports Markdown. Evidence in [Home](../components/Home.tsx) and [the streaming API](../app/api/research/route.ts).
- Implemented Tavily evidence ranking, schema-validated Gemini and OpenAI adapters and a two-step citation check combining source-ID validation with snippet review. See [research modules](../lib/research/).
- Added server-side credential isolation, request validation, per-instance throttling and cancellation for a public keyless demo. See [architecture](architecture.md).
- Developed a resumable evaluation harness for [20 fixed questions](../evals/topics.json), with offline fixtures, human claim sampling and five separate plain-model comparisons. See [report generation](../evals/report.ts).
