import { expect, test } from "vitest";
import type { DecisionBrief } from "../lib/research/models";
import { renderBriefMarkdown } from "../lib/research/rendering";

const brief: DecisionBrief = {
  question: "Upgrade?",
  recommendation: "Test first.",
  confidence: "medium",
  reasons: [{ text: "Features", sourceIds: ["S1"], supported: false }],
  risks: [{ text: "Migration", sourceIds: ["S1"], supported: false }],
  changeConditions: ["Tests fail"],
  nextSteps: ["Run tests"],
  unsupportedClaims: [],
  sources: [{ id: "S1", title: "Guide", url: "https://example.org/docs", snippet: "Text", sourceType: "official_docs" }],
};

test("renders ordered sections, findings and numbered sources deterministically", () => {
  const result = renderBriefMarkdown(brief);
  expect(renderBriefMarkdown(brief)).toBe(result);
  expect(result.match(/^#.+$/gm)).toEqual([
    "# Upgrade?", "## Recommendation", "## Key reasons", "## Risks and trade-offs",
    "## What would change this recommendation", "## Suggested next steps",
    "## Unsupported claims", "## Sources",
  ]);
  expect(result).toContain("- Features [S1]");
  expect(result).toContain("- Migration [S1]");
  expect(result).toContain("1. [S1] [Guide](<https://example.org/docs>) — official_docs");
});

test("makes empty unsupported claims explicit", () => {
  expect(renderBriefMarkdown(brief)).toContain("## Unsupported claims\n\nNone.");
});

test("escapes HTML, injected links and extra headings", () => {
  const hostile = "<img src=x>\n## Extra [go](javascript:bad)";
  const result = renderBriefMarkdown({
    ...brief, recommendation: "1. test", reasons: [{ ...brief.reasons[0], text: hostile }],
    sources: [{ ...brief.sources[0], title: hostile }],
    unsupportedClaims: ["Unproven"],
  });
  expect(result).not.toMatch(/<img|\n## Extra|\[go\]\(/);
  expect(result.match(/&lt;img src=x&gt;/g)).toHaveLength(2);
  expect(result).toContain("- Unproven");
  expect(result).toContain("1\\. test");
});
