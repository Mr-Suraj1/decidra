import { useEffect, useRef, useState } from "react";
import { example } from "./example";
import { library, adoption } from "./storyData";

const migration = {
  ...example,
  citations: example.sources.filter(source => example.reasons.some(item => item.sourceIds.includes(source.id))),
};

const beats = [
  { heading: "Migration decisions", data: migration,
    copy: "Check what breaks when you upgrade a framework or runtime. Identify what to test before rollout and when to roll back." },
  { heading: "Library and framework choices", data: library,
    copy: "Compare tools against your production needs. See which trade-offs matter and what would change the recommendation." },
  { heading: "Architecture adoption", data: adoption,
    copy: "Decide when a new database or infrastructure component earns its place. Weigh the benefits against the work of operating it." },
];

function Card({ data }: { data: typeof library }) {
  return (
    <article className="decisionCard">
      <span className="badge">{data.confidence} confidence</span>
      <h3>{data.question}</h3>
      <p title={data.recommendation}>{data.recommendation}</p>
      <div>{data.citations.map(source => (
        <a className="badge citation" key={source.id} href={source.url} target="_blank"
          title={source.title} aria-label={`${source.id}: ${source.title}`} rel="noopener noreferrer">[{source.id}]</a>
      ))}</div>
    </article>
  );
}

export default function DecisionStory() {
  const [current, setCurrent] = useState(0);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const elements = root.current!.querySelectorAll(".beat");
    let observer: IntersectionObserver;
    function watch() {
      observer?.disconnect();
      const inset = Math.round(window.innerHeight * 0.49);
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(Number((entry.target as HTMLElement).dataset.index));
        }
      }, { rootMargin: `-${inset}px 0px -${inset}px 0px` });
      elements.forEach(element => observer.observe(element));
    }
    watch();
    window.addEventListener("resize", watch);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", watch);
    };
  }, []);

  return (
    <section ref={root} className="story" aria-label="Decision types">
      <div className="storyPanel">
        {beats.map(({ data }, i) => (
          <div key={data.question} inert={current !== i}><Card data={data} /></div>
        ))}
      </div>
      <div>
        {beats.map(({ heading, copy, data }, i) => (
          <div className="beat" key={heading} data-index={i}>
            <span className="eyebrow">0{i + 1} / 03</span>
            <h2>{heading}</h2>
            <p>{copy}</p>
            <div className="storyMobile"><Card data={data} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}
