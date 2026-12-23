// Live q01 (2026-12-22 UTC). Only retained findings and their cited source metadata.
import type { DecisionBrief, SourceRecord } from "../lib/research/models";

export const example = {
  "question": "Should we migrate from Next.js 14 to Next.js 15 now?",
  "recommendation": "Migrate to Next.js 15 when you have time to test and fix caching and async API usage, as Next.js 13 or 14 are no longer maintained.",
  "confidence": "medium",
  "reasons": [
    {
      "text": "Next.js 13 or 14 are no longer maintained.",
      "sourceIds": [
        "S8"
      ],
      "supported": true
    },
    {
      "text": "Next.js 15 is a recommended upgrade for apps already on 13 or 14, introducing performance-optimized architecture around React Server Components, Partial Prerendering, and a tighter Edge-first runtime.",
      "sourceIds": [
        "S1",
        "S2"
      ],
      "supported": true
    }
  ],
  "risks": [
    {
      "text": "Breakage can occur due to now-async request APIs (cookies, headers, params, searchParams) and changed caching defaults.",
      "sourceIds": [
        "S1",
        "S10"
      ],
      "supported": true
    }
  ],
  "unsupportedClaims": [],
  "sources": [
    {
      "id": "S1",
      "title": "Upgrade to Next.js 15 — breaking changes & migration guide · Versions.dev",
      "url": "https://versions.dev/modernize/nextjs/upgrade-to-nextjs-15",
      "sourceType": "other"
    },
    {
      "id": "S2",
      "title": "Next.js 15 Architecture: Should You Migrate or Not? - DEV Community",
      "url": "https://dev.to/andrewjames/nextjs-15-architecture-should-you-migrate-or-not-1d02",
      "sourceType": "other"
    },
    {
      "id": "S8",
      "title": "Migrating to Next.js 15: a step-by-step guide | Lenobot",
      "url": "https://lenobot.com/en/blog/nextjs-15-migrer-site-2026",
      "sourceType": "blog"
    },
    {
      "id": "S10",
      "title": "Next.js 15 Upgrade Guide & New Features - Lucky Media",
      "url": "https://www.luckymedia.dev/blog/next-js-15-an-early-look-and-release-date",
      "sourceType": "blog"
    }
  ]
} satisfies Pick<DecisionBrief, "question" | "recommendation" | "confidence" | "reasons" | "risks" | "unsupportedClaims"> & { sources: Omit<SourceRecord, "snippet">[] };
