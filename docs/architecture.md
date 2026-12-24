# Decidra architecture

Decidra is one Next.js application. The browser stores up to 30 research conversations in localStorage. The app has no server-side conversation database or background worker. A request owns its stream, deadline and cancellation signal.

## From question to decision

1. `app/page.tsx` renders the landing page. `app/app/page.tsx` passes availability flags to `components/Home.tsx`. The browser handles recognized small talk locally through `components/intent.ts`. For research follow-ups, `components/chat.ts` appends the previous decision question and a recommendation excerpt to the typed context within the 2,000-character limit. `QuestionForm` and the API use the same Zod input contract.
2. `app/api/research/route.ts` checks the body size, provider and credentials, applies the IP bucket and streams newline-delimited JSON. `lib/research/pipeline.ts` is the only workflow. A disconnect requests cancellation. The internal deadline is 120 seconds within the route's 300-second budget.
3. `search.ts` sends the question and options to Tavily. It normalizes HTTP(S) URLs, deduplicates hits, classifies by URL and title, ranks sources and assigns S identifiers. Evidence building is part of the search stage. Fewer than five usable sources produces a failed run with available records. Ranking heuristics cannot establish source authority.
4. `synthesis.ts` sends structured input and evidence to the writer. `model-provider.ts` adapts schema-constrained requests to Gemini or OpenAI, then Zod checks the returned JSON. `providers.ts` handles timeouts, typed errors and bounded retries. The writer receives snippets, not full pages.
5. `verification.ts` checks IDs in reasons and risks against this run's sources. Uncited or unresolved findings move to unsupported claims. The reviewer sees indexed findings and cited snippets. It must return a verdict per finding with a reason referring to its cited IDs. Overstated and unsupported findings move out of the retained list. A resolving ID alone cannot establish factual support.
6. `rendering.ts` escapes Markdown. The browser reads events using `components/stream.ts`, renders React text, links citations to sources and downloads the supplied Markdown locally. No automatic reruns occur.

## Outcomes

- Success means automated verification completed with supported reasons. The [human review](../README.md#evaluation) covers a sample of benchmark findings only.
- Partial means a brief exists but review was unavailable or no supported reasons remain. A partial brief may include findings checked only for ID resolution.
- Failed means the pipeline could not issue a brief. Safe errors and any available sources remain visible. Invalid inputs or missing credentials instead fail before streaming. A streaming HTTP 200 alone does not prove success.

## Credentials and quota

- The public UI collects no keys. Production uses the owner's `GEMINI_API_KEY` and `TAVILY_API_KEY` in Vercel server variables only. No provider selector, login or passcode. Removing credentials disables generation. The owner accepts that other visitors can exhaust quota for everyone. Keep provider billing and automatic upgrades disabled.
- Local development uses the same variable names in ignored `.env.local` with `DECIDRA_LOCAL_KEYS=1`. The browser receives availability and sends a flag. The API requires a same-origin loopback POST in development outside Vercel. No owner credentials reach the client, repository or evaluator through this path.
- API-only callers may provide a complete model and search key pair. Any credential header excludes shared credentials. OpenAI requires caller keys. The app forwards credentials only to the corresponding service. Never log headers, queries or evidence. Source snippets, context and question go to the selected model. Tavily receives the search query.
- `lib/rate-limit.ts` uses a bounded per-instance map. Client IP is a throttling hint. The bucket holds five tokens and gains one every two minutes. Ten accepted runs per page and one in flight per tab add friction. Separate instances, refreshes and cold starts limit these controls. They cannot guarantee a spending cap.

## Offline and live evaluation

The CLI compiles with TypeScript and calls the real pipeline directly. It does not start Next.js, load environment files or use the public demo. Timings exclude browser, route and inter-question delays. Fixtures replace outbound HTTP only. An exhausted quota stops further outbound calls, records the terminal result and leaves remaining questions pending. Plain Gemini answers receive only the question and a separate instruction, with no tools, retrieved context or pipeline imports.

The evaluator uses the first and last cited findings of successful briefs, once each when distinct positions exist. This deterministic sample may favor the first reason and last risk. A human checks the source text independently. Model flags, primary-source share and citation resolution do not replace that check.
