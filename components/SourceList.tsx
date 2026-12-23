import type { SourceRecord } from "../lib/research/models";
import Icon from "./Icon";

const labels = {
  official_docs: "Official docs", release_notes: "Release notes",
  github: "GitHub", blog: "Blog", other: "Other",
};

export default function SourceList({ sources, active, preview }: {
  sources: (Omit<SourceRecord, "snippet"> & { snippet?: string })[];
  active: string;
  preview?: string;
}) {
  return (
    <aside className="sources" aria-label="Sources">
      <h2>Sources <span className="counter">{sources.length}</span></h2>
      {sources.map(source => {
        const url = URL.canParse(source.url) ? new URL(source.url) : null;
        if (!url || !["http:", "https:"].includes(url.protocol)) {
          return <p key={source.id} id={source.id} tabIndex={-1}>{source.id} · {source.title} · {source.url} {source.snippet}</p>;
        }
        return (
          <a key={source.id} id={source.id} href={source.url} target="_blank" rel="noopener noreferrer"
            data-preview={preview === source.id || undefined}
            aria-current={active === source.id ? "true" : undefined}>
            <span className="badge sourceId" style={{ whiteSpace: "nowrap" }}>{source.id}</span>
            <small className={`sourceType ${source.sourceType}`}>
              {labels[source.sourceType]}
            </small>
            <Icon name="link" />
            <strong>{source.title}</strong>
            <small>{url.hostname}</small>
          </a>
        );
      })}
    </aside>
  );
}
