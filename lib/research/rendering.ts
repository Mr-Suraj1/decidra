import type { DecisionBrief, Finding } from "./models";

// Keep each untrusted field on one line and escape inline Markdown syntax.
function plain(value: string) {
  return value.replace(/\s+/g, " ").trim()
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/[\\`*_{}[\]()#+!|~$]/g, "\\$&")
    .replace(/^([-=>])/, "\\$1")
    .replace(/^(\d+)\.(?=\s|$)/, "$1\\.");
}

function findings(items: Finding[]) {
  return items.map(({ text, sourceIds }) => {
    const markers = sourceIds.map(id => `[${id}]`).join(" ");
    return `- ${plain(text)} ${markers}`;
  });
}

function bullets(items: string[]) {
  return items.map(item => `- ${plain(item)}`);
}

export function renderBriefMarkdown(brief: DecisionBrief): string {
  const sources = brief.sources.map((source, index) => {
    const url = new URL(source.url);
    if (!["http:", "https:"].includes(url.protocol)) throw new TypeError("Invalid source URL");
    const date = source.publishedDate ? `, ${plain(source.publishedDate)}` : "";
    return `${index + 1}. [${source.id}] [${plain(source.title)}](<${url.href}>) — ${source.sourceType}${date}`;
  });

  return [
    `# ${plain(brief.question)}`,
    "## Recommendation", plain(brief.recommendation), `**Confidence:** ${brief.confidence}`,
    "## Key reasons", findings(brief.reasons).join("\n"),
    "## Risks and trade-offs", findings(brief.risks).join("\n"),
    "## What would change this recommendation", bullets(brief.changeConditions).join("\n"),
    "## Suggested next steps", bullets(brief.nextSteps).join("\n"),
    "## Unsupported claims",
    brief.unsupportedClaims.length ? bullets(brief.unsupportedClaims).join("\n") : "None.",
    "## Sources", sources.join("\n"),
  ].join("\n\n") + "\n";
}
