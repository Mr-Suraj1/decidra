import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { example } from "./example";
import Icon from "./Icon";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(preference);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

const reason = example.reasons[0];
const cited = reason.sourceIds[0];
const sources = example.sources.filter(source =>
  example.reasons.some(item => item.sourceIds.includes(source.id))
);
const count = example.reasons.length + example.risks.length + example.unsupportedClaims.length;
const search = example.question.length;
const draft = search + sources.length + 1;
const highlight = draft + 2;
const done = highlight + 1;

function delay(frame: number) {
  if (frame < search) return 45;
  if (frame === search) return 1300;
  if (frame < draft) return 850;
  if (frame === draft) return 2800;
  if (frame === done) return 5000;
  return 1800;
}

// Only the frame changes. All elements reserve their final space throughout the loop.
export default function ProductDemo() {
  const reduced = useSyncExternalStore(subscribe,
    () => !!window.matchMedia?.(preference).matches, () => false);
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [frame, setFrame] = useState(0);
  const step = reduced ? done : frame;

  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (paused || !visible || reduced) return;
    const timer = window.setTimeout(() => setFrame(frame === done ? 0 : frame + 1), delay(frame));
    return () => window.clearTimeout(timer);
  }, [frame, visible, paused, reduced]);

  return (
    <section id="how-it-works" className="demo" ref={root} aria-label="Example walkthrough"
      data-paused={paused || !visible} data-complete={step === done}>
      <div className="row demoHeader">
        <h2>See how it works</h2>
        {!reduced && <button type="button" onClick={() => setPaused(!paused)}
          aria-label={paused ? "Play demo" : "Pause demo"}>
          <Icon name={paused ? "play" : "pause"} />{paused ? "Play" : "Pause"}
        </button>}
      </div>
      <div className="demoFrame" aria-hidden="true">
        <div className="demoQuery">
          <Icon name="search" />
          <div>{example.question.slice(0, step)}<span>{example.question.slice(step)}</span></div>
        </div>
        <div className="demoStage">
          {step < search ? "Decision question" : step < draft ? "Searching the web…" :
            step < highlight ? "Drafting the brief…" : step < done ? "Checking citations…" : "Brief ready"}
        </div>
        <div className="demoGrid">
          <div className="demoEvidence">
            {sources.map((source, i) => (
              <div key={source.id} className="demoSlot">
                <div className="demoSource" data-visible={step > search + i}
                  data-highlight={step >= highlight && source.id === cited}>
                  <span className="badge sourceId">{source.id}</span>
                  <div><strong>{source.title}</strong><small>{new URL(source.url).hostname}</small></div>
                </div>
              </div>
            ))}
          </div>
          <div className="demoAnswer">
            <div className="demoSlot">
              <div className="recommendation" data-visible={step >= draft}>
                <strong>Recommendation</strong>
                <p>{example.recommendation}</p>
              </div>
            </div>
            <div className="demoSlot">
              <div className="demoReason" data-visible={step > draft}>
                <Icon name="check" />
                <div>{reason.text} <span className="badge citation" data-pulse={step === highlight}>[{cited}]</span></div>
              </div>
            </div>
            <div className="claims clear" data-visible={step === done}>
              <Icon name="check" /><div><strong>Flagged claims</strong>
                <span>{count} claims checked · {example.unsupportedClaims.length} flagged</span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
