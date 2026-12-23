import Icon from "./Icon";
import type { RunEvent } from "../lib/research/events";

const labels = { search: "Search", synthesis: "Synthesis", verification: "Verification" };
const steps = { search: "Search the web", synthesis: "Draft the brief", verification: "Verify findings" };
type Stage = keyof typeof labels;
export type Progress = Partial<Record<Stage, "running" | "failed" | number>>;

export default function ProgressSteps({ progress, result, interrupted }: {
  progress: Progress;
  result?: Extract<RunEvent, { status: string }>;
  interrupted?: string;
}) {
  return (
    <div>
      <ol aria-label="Research progress" className={result?.status === "success" ? "steps finished" : "steps"}>
        {(["search", "synthesis", "verification"] as const).map(stage => {
          const step = progress[stage];
          const state = typeof step === "number" ? "completed" : step ?? (result || interrupted ? "skipped" : "pending");
          return (
            <li key={stage} className={state === "failed" ? "stepFailed" : state}>
              <span className="marker" aria-hidden="true">
                {state === "completed" && <Icon name="check" />}
                {state === "failed" && "!"}
              </span>
              <strong>{steps[stage]}</strong>
              <span aria-live="polite" aria-atomic="true">
                <span className="sr-only">{steps[stage]} </span>
                <span>{typeof step === "number" && result?.status === "success"
                  ? `${(step / 1000).toFixed(2)}s`
                  : typeof step === "number" ? `completed · ${(step / 1000).toFixed(2)}s` : state}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {interrupted && <p id="outcome" tabIndex={-1} role="status" className="failed notice">{interrupted}</p>}
      {result && (
        <div id="outcome" role="status" tabIndex={-1} className="outcome">
          {result.status === "failed" ? (
            <p className="failed notice">
              <strong>{labels[result.stage]} failed. </strong>{result.message} {result.latencySeconds.toFixed(2)}s
            </p>
          ) : (
            <>
              <span className={`statusPill ${result.status}`}>
                <Icon name={result.status === "success" ? "check" : "risk"} />
                {result.status === "success" ? "Brief ready" : "Brief ready with warnings"} · {result.latencySeconds.toFixed(2)}s
              </span>
              {result.status === "partial" && <p className="partial detail">{result.message}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
