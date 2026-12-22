// Only the dry run uses this transport. Unexpected requests never reach fetch.
export function offline(id: string): typeof fetch {
  return async (url, init) => {
    if (String(url) === "https://api.tavily.com/search") {
      return Response.json({ results: Array.from({ length: id === "q20" ? 2 : 5 }, (_, i) => ({
        title: "Fixture " + i, content: "Synthetic evidence " + i,
        url: "https://example.org/" + (i < 3 ? "docs/" : "") + i,
      })) });
    }
    if (!String(url).includes("generativelanguage.googleapis.com/")) throw new Error("Unknown fixture");
    const fields = JSON.parse(String(init?.body)).generationConfig?.responseJsonSchema.properties;
    const data = fields?.verdicts ? { verdicts: [
      { index: 0, verdict: "supported", reason: "S1 fixture" },
      { index: 1, verdict: "supported", reason: "S2 fixture" },
      { index: 2, verdict: "unsupported", reason: "S3 fixture" },
    ] } : {
      recommendation: "Fixture", confidence: "low",
      reasons: [{ text: "Example", sourceIds: ["S1"] }],
      risks: [{ text: "Example risk", sourceIds: ["S2"] }, { text: "Weak", sourceIds: ["S3"] }],
      changeConditions: [], nextSteps: [], unsupportedClaims: [],
    };
    if (fields?.verdicts && id === "q19") return Response.json({});
    const text = fields ? JSON.stringify(data) : "Offline plain-answer fixture";
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
  };
}
