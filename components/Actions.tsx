import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

function download(markdown: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  link.download = "decidra-brief.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Actions({ title, markdown, children }: {
  title: string; markdown: string; children: React.ReactNode;
}) {
  const [feedback, setFeedback] = useState("");
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function send(share: boolean) {
    try {
      if (share && navigator.share) {
        await navigator.share({ title, text: markdown });
        return;
      }
      await navigator.clipboard.writeText(markdown);
      setFeedback("Copied");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setFeedback("Couldn’t share or copy. Try downloading.");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback(""), 2400);
  }

  return (
    <div className="actions" role="group" aria-label="Brief actions">
      <button title="Copy Markdown" aria-label="Copy" onClick={() => send(false)}><Icon name={feedback === "Copied" ? "check" : "copy"} /></button>
      <button title="Download Markdown" aria-label="Download" onClick={() => download(markdown)}><Icon name="download" /></button>
      <button title="Share" aria-label="Share" onClick={() => send(true)}><Icon name="share" /></button>
      {children}
      <span role="status">{feedback}</span>
    </div>
  );
}
