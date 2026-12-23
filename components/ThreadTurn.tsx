import { useState } from "react";
import { Examples, Suggestions } from "./QuestionForm";
import BriefView from "./BriefView";
import SourceList from "./SourceList";
import Panel from "./Panel";
import Icon from "./Icon";
import Actions from "./Actions";
import type { Turn } from "./chat";

export default function ThreadTurn({ turn, ask, retry, cancel }: {
  turn: Turn; ask: (text: string) => void; retry?: () => void; cancel?: () => void;
}) {
  const [active, setActive] = useState<string>();
  const { input, reply, output, seconds, phase, warning, error } = turn;
  const sources = output?.brief.sources ?? turn.sources ?? [];
  const browse = sources.length > 0 && (
    <button className="browse" title="View sources" onClick={() => setActive("")}>
      <Icon name="stack" />Sources · {sources.length}
    </button>
  );

  return (
    <section className="turn">
      <div className="questionBubble">{input.question}</div>
      {reply && <p>{reply}</p>}
      <div aria-live="polite">
        {phase && <span className="phase">{phase}</span>}
        {seconds !== undefined && <div className="briefHeading">
          <h2 className="briefTitle">Decision brief</h2>
          <span className={warning ? "statusPill partial" : "statusPill success"}>
            <Icon name={warning ? "risk" : "check"} />
            {warning ? "Brief ready with warnings" : "Brief ready"} · {seconds.toFixed(2)}s
          </span>
        </div>}
        {warning && <p className="partial notice">{warning}</p>}
      </div>
      {reply && <Examples fill={ask} />}
      {error && <p role="alert" className="failed notice">{error}</p>}
      {cancel && <button className="quietAction" onClick={cancel}>Cancel</button>}
      {(error || warning) && <button className="textButton" disabled={!retry} onClick={retry}>Retry</button>}
      {output && seconds !== undefined ? <>
        <BriefView brief={output.brief} cite={setActive} reviewed={!!turn.reviewed} />
        <Actions title={output.brief.question} markdown={output.markdown}>{browse}</Actions>
        <Suggestions brief={output.brief} onAsk={ask} />
      </> : browse}
      {active !== undefined && <Panel label="Sources" active={active} close={() => setActive(undefined)}>
        <SourceList sources={sources} active={active} />
      </Panel>}
    </section>
  );
}
