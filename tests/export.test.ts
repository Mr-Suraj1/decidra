import { expect, test } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { pdf, pdfDefinition } from "../components/pdf";
import { word } from "../components/word";
import type { DecisionBrief } from "../lib/research/models";

const brief: DecisionBrief = {
  question: "Which stack?", confidence: "medium", recommendation: "Run a trial first.",
  reasons: [{ text: "Lower cost", sourceIds: ["S1"], supported: true }],
  risks: [], changeConditions: ["Traffic increases"], nextSteps: ["Run a load test"],
  unsupportedClaims: ["Latency is lower — unsupported: No benchmark in S1."],
  sources: [{ id: "S1", sourceType: "other", title: "Guide", url: "https://example.org/guide", snippet: "Cost" }],
};
const expected = [brief.question, brief.recommendation, brief.unsupportedClaims[0], "2 claims checked · 1 flagged",
  "Lower cost [S1]", brief.sources[0].url, brief.changeConditions[0], brief.nextSteps[0]];

test("PDF renders the brief with cited evidence and review counts", async () => {
  const body = JSON.stringify(pdfDefinition(brief, true).content);
  for (const value of expected) expect(body).toContain(value);
  const blob = await pdf(brief, true);
  expect(await blob.slice(0, 5).text()).toBe("%PDF-");
  expect(await blob.slice(-10).text()).toContain("%%EOF");
});

test("Word document embeds actual headings, bullets and clickable source links", async () => {
  const file = await word(brief, true);
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const xml = strFromU8(files["word/document.xml"]);
  const relationships = strFromU8(files["word/_rels/document.xml.rels"]);
  for (const value of expected) expect(xml).toContain(value);
  expect(xml).toContain("Heading1");
  expect(xml).toContain("w:numPr");
  expect(xml).toContain("w:hyperlink");
  expect(relationships).toContain(brief.sources[0].url);
});
