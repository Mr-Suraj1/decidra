import { useEffect, useRef, useState } from "react";
import type { DecisionBrief } from "../lib/research/models";
import Icon from "./Icon";

const formats = { md: "Markdown", pdf: "PDF", docx: "Word document (.docx)" };

export default function Download({ brief, markdown, reviewed }: {
  brief: DecisionBrief; markdown: string; reviewed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  async function save(format: keyof typeof formats) {
    setOpen(false);
    setBusy(true);
    setFailed(false);
    toggle.current?.focus();
    try {
      const blob = format === "md" ? new Blob([markdown], { type: "text/markdown;charset=utf-8" })
        : format === "pdf" ? await (await import("./pdf")).pdf(brief, reviewed)
        : await (await import("./word")).word(brief, reviewed);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `decidra-brief.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="downloads" ref={root} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={event => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <button type="button" className="outline" ref={toggle} aria-expanded={open}
        disabled={busy} onClick={() => setOpen(!open)}>
        <Icon name="download" />{busy ? "Preparing file…" : "Download"}<Icon name="down" />
      </button>
      {open && <div role="group" aria-label="Download format">
        {(Object.keys(formats) as (keyof typeof formats)[]).map(format => (
          <button type="button" key={format} onClick={() => save(format)}>{formats[format]}</button>
        ))}
      </div>}
      {failed && <p role="alert">Could not prepare this file. Try again or choose another format.</p>}
    </div>
  );
}
