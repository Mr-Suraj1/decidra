import { useState } from "react";
import type { ModelProvider } from "../lib/research/model-provider";
import Icon from "./Icon";

export type Keys = { provider: ModelProvider; modelKey: string; tavily: string; local?: boolean };

function Secret({ name, value, update }: { name: string; value: string; update: (value: string) => void }) {
  const [visible, reveal] = useState(false);
  const unusual = value && (value.trim().length < 16 || value.length > 512 || /\s/.test(value));
  return <div>
    <label htmlFor={name}>{name} API key</label>
    <div className="row">
      <input id={name} type={visible ? "text" : "password"} autoComplete="off" spellCheck={false}
        value={value} placeholder={`Enter ${name} key`} onChange={event => update(event.target.value)} />
      <button type="button" className="textButton" aria-label={`${visible ? "Hide" : "Show"} ${name} key`}
        onClick={() => reveal(!visible)}>{visible ? "Hide" : "Show"}</button>
    </div>
    {unusual && <p className="hint">Double-check the length and spacing of your {name} key.</p>}
  </div>;
}

export default function KeySettings({ demo, keys, change }: {
  demo: boolean; keys: Keys; change: (keys: Keys) => void;
}) {
  const [revision, reset] = useState(0);
  const gemini = keys.provider === "gemini";
  const name = gemini ? "Gemini" : "OpenAI";
  const empty = !keys.modelKey && !keys.tavily;
  const status = keys.local ? "Local server selected" : keys.modelKey.trim() && keys.tavily.trim()
    ? "Both keys set" : empty && demo && gemini ? "Shared demo · no keys needed" : "Both keys required";
  return <>
    <details className="keys" open={!demo}>
      <summary>API keys · {status}</summary>
      <div className="row flex-wrap">
        <label>Model provider
          <select className="ml-2 border border-gray-300 rounded-lg p-2" value={keys.provider}
            onChange={event => {
              reset(revision + 1);
              change({ ...keys, provider: event.target.value === "openai" ? "openai" : "gemini", modelKey: "", local: false });
            }}>
            <option value="gemini">Gemini — free key</option>
            <option value="openai">OpenAI</option>
          </select>
        </label>
        <button type="button" className="textButton" disabled={empty && !keys.local}
          onClick={() => {
            reset(revision + 1);
            change({ provider: keys.provider, modelKey: "", tavily: "" });
          }}>Clear keys</button>
      </div>
      {process.env.NODE_ENV === "development" && gemini && (
        <label className="row my-3">
          <input type="checkbox" checked={!!keys.local}
            onChange={event => change({ ...keys, local: event.target.checked, modelKey: "", tavily: "" })} />
          Use Gemini and Tavily keys from the local development server
        </label>
      )}
      {keys.local ? <p className="hint">Keys come from .env.local. Uncheck to enter other keys.</p> : <>
        {demo && gemini && <p className="hint">Leave both blank for shared quota or supply both to use your own.</p>}
        <div className="pair" key={revision}>
          <Secret name={name} value={keys.modelKey} update={modelKey => change({ ...keys, modelKey })} />
          <Secret name="Tavily" value={keys.tavily} update={tavily => change({ ...keys, tavily })} />
        </div>
        <div className="row flex-wrap">
          <a target="_blank" rel="noopener noreferrer"
            href={gemini ? "https://aistudio.google.com/apikey" : "https://platform.openai.com/"}>
            {gemini ? "Get a free Gemini key · No card required" : "Get an OpenAI key"} <Icon name="link" />
          </a>
          <a href="https://app.tavily.com/" target="_blank" rel="noopener noreferrer">Get a Tavily key <Icon name="link" /></a>
        </div>
        <p className="hint">Keys you enter stay in page memory until cleared or refreshed. For each run the hosted
          app sends them over HTTPS to Decidra’s API, which uses each with its provider. Decidra never saves or logs them.</p>
      </>}
    </details>
    <p className="hint mt-3">Tavily receives your question and options for search. {name} receives the question,
      context, options and source snippets for writing and review.
      {gemini && " Google may use free-tier prompts and responses to improve its products. Avoid private material."}</p>
  </>;
}
