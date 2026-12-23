import Icon from "./Icon";
import type { ModelProvider } from "../lib/research/model-provider";
import type { RunEvent } from "../lib/research/events";

const labels = { search: "Search", synthesis: "Synthesis", verification: "Verification" };
const steps = { search: "Search the web", synthesis: "Draft the brief", verification: "Verify findings" };
type Stage = keyof typeof labels;
export type Progress = Partial<Record<Stage, "running" | "failed" | number>>;

export default function ProgressSteps({ provider, progress, result, interrupted }: {
  provider: ModelProvider;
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
      {result && <div id="outcome" role="status" tabIndex={-1} className={`notice ${result.status}`}>
        {result.status === "failed" && <strong>{labels[result.stage]} failed. </strong>}
        {result.status === "partial" && <strong>Partial brief. </strong>}
        {result.status === "success" ? "Brief complete." : result.message}
        {" "}{result.latencySeconds.toFixed(2)}s
        {provider === "gemini" && " · Gemini free tier: $0"}
        {provider === "openai" && result.costEstimate !== undefined && ` · Estimated OpenAI cost $${result.costEstimate.toFixed(5)}`}
      </div>}
    </div>
  );
}
