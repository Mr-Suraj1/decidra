# Decidra

[Live demo](https://decidra-sooty.vercel.app/) · [GitHub repository](https://github.com/Mr-Suraj1/decidra)

Technical decisions, backed by sources you can check.

Decidra will turn a developer’s question into a decision brief with numbered sources and explicit warnings for unsupported claims.

**Session 4 of 8 · Citation verification.** Code checks citation IDs before a reviewer assesses findings against cited snippets. Offline fixtures cover fabricated IDs, verdicts and reviewer outages. The live form is disabled and `POST /api/research` returns HTTP 501 until Session 5.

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
- [ ] 5. Stream research progress and terminal states
- [ ] 6. Build the decision brief interface
- [ ] 7. Add visitor-supplied keys, safety controls and accessibility checks
- [ ] 8. Benchmark quality and publish launch documentation
