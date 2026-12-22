import type { ModelProvider } from "../lib/research/model-provider";
import Icon from "./Icon";

export type Keys = { provider: ModelProvider; modelKey: string; tavily: string; local?: boolean };

export default function KeySettings({ keys, change }: { keys: Keys; change: (keys: Keys) => void }) {
  const gemini = keys.provider === "gemini";
  const name = gemini ? "Gemini" : "OpenAI";
  return (
    <div className="keys">
      <div className="row">
        <h2><Icon name="key" /> API keys</h2>
        <button type="button" className="textButton" disabled={!keys.modelKey && !keys.tavily}
          onClick={() => change({ ...keys, modelKey: "", tavily: "" })}>Clear keys</button>
      </div>
      <div className="row flex-wrap my-2">
        <label>Model provider
          <select className="ml-2 border border-gray-300 rounded-lg p-2" value={keys.provider}
            onChange={event => change({
              ...keys, provider: event.target.value === "openai" ? "openai" : "gemini", modelKey: "", local: false,
            })}>
            <option value="gemini">Gemini — free key</option>
            <option value="openai">OpenAI</option>
          </select>
        </label>
        <a className="textButton inline-flex items-center gap-1" target="_blank" rel="noopener noreferrer"
          href={gemini ? "https://aistudio.google.com/apikey" : "https://platform.openai.com/"}>
          {gemini ? "Get a free Gemini key · No card required" : "Get an OpenAI key"} <Icon name="link" />
        </a>
      </div>
      {process.env.NODE_ENV === "development" && gemini && (
        <label className="my-3">
          <input type="checkbox" style={{ width: "auto" }} checked={!!keys.local}
            onChange={event => change({ ...keys, local: event.target.checked, modelKey: "", tavily: "" })} />
          {" "}Use Gemini and Tavily keys from the local development server
        </label>
      )}
      {keys.local ? <p className="hint">Your keys stay in .env.local on this computer. Uncheck to enter other keys.</p> : <>
      <div className="pair">
        <label>{name} API key
          <input type="password" autoComplete="off" required spellCheck={false}
            placeholder={gemini ? "Enter Gemini key" : "sk-..."} value={keys.modelKey}
            onChange={event => change({ ...keys, modelKey: event.target.value })} />
        </label>
        <label>Tavily API key
          <input type="password" autoComplete="off" required spellCheck={false}
            placeholder="tvly-..." value={keys.tavily}
            onChange={event => change({ ...keys, tavily: event.target.value })} />
        </label>
      </div>
      <p className="hint">Keys stay in browser memory and go only to Decidra’s API for your run.</p>
      </>}
    </div>
  );
}
