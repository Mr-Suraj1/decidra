import { z } from "zod";
import { ResearchError } from "./errors";
import {
  ResearchInputSchema,
  SourceRecordSchema,
  type ResearchInput,
  type SourceRecord,
} from "./models";
import { requestJson } from "./providers";

const tavilyResponse = z.object({
  results: z.array(z.object({
    title: z.string().trim(),
    url: z.string().trim(),
    content: z.string().trim(),
    published_date: z.string().trim().nullish(),
  })),
});

type SearchRequest = ResearchInput & {
  apiKey?: string;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
};

type Candidate = Omit<SourceRecord, "id">;

const priority = { official_docs: 0, release_notes: 0, github: 1, other: 2, blog: 3 };

function canonicalUrl(raw: string) {
  if (!/^https?:\/\//i.test(raw) || !URL.canParse(raw)) return;
  const url = new URL(raw);
  if (url.username || url.password) return;
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  for (const key of Array.from(url.searchParams.keys())) {
    if (/^(utm_.*|fbclid|gclid|msclkid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url;
}

// URL and title patterns are heuristics, not proof of a publisher's authority.
function classify(url: URL, title: string): SourceRecord["sourceType"] {
  const host = url.hostname;
  if (/(^|\.)github\.com$/.test(host)) return "github";
  if (/\b(change[ -]?logs?|release[ _-]?notes?)\b/i.test(
    [host, url.pathname, title].join(" "),
  )) return "release_notes";
  if (/^docs\./.test(host) || /\/docs(?:\/|$)/i.test(url.pathname)) return "official_docs";
  if (/^blog\./.test(host) || /\/blog(?:\/|$)/i.test(url.pathname)) return "blog";
  return "other";
}

export async function searchSources({
  apiKey, fetchFn = fetch, signal, ...input
}: SearchRequest): Promise<SourceRecord[]> {
  const parsed = ResearchInputSchema.safeParse(input);
  if (!parsed.success) throw new ResearchError("invalid_input");
  const key = apiKey?.trim();
  if (!key) throw new ResearchError("missing_api_key");
  if (/\s/.test(key)) throw new ResearchError("invalid_api_key");

  const { question, options = [] } = parsed.data;
  const query = [question, ...options].join(" ");
  const payload = await requestJson((requestSignal) =>
    fetchFn("https://api.tavily.com/search", {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, max_results: 10 }),
      signal: requestSignal,
    }), signal);

  const response = tavilyResponse.safeParse(payload);
  if (!response.success) throw new ResearchError("invalid_provider_response");

  // Replacing a Map value preserves the first hit's relevance position.
  const unique = new Map<string, Candidate>();
  for (const hit of response.data.results) {
    const url = canonicalUrl(hit.url);
    if (!url || !hit.content || !hit.title) continue;
    const previous = unique.get(url.href);
    if (previous && previous.snippet.length >= hit.content.length) continue;
    unique.set(url.href, {
      title: hit.title,
      url: url.href,
      snippet: hit.content,
      sourceType: classify(url, hit.title),
      ...(hit.published_date && { publishedDate: hit.published_date }),
    });
  }

  const ranked = Array.from(unique.values())
    .sort((a, b) => priority[a.sourceType] - priority[b.sourceType])
    .map((source, index) => ({
      ...source,
      id: `S${index + 1}`,
      snippet: source.snippet.slice(0, 500).trimEnd(),
    }));
  const records = SourceRecordSchema.array().safeParse(ranked);
  if (!records.success) throw new ResearchError("invalid_provider_response");
  if (records.data.length < 5) throw new ResearchError("insufficient_evidence", records.data);
  return records.data;
}
