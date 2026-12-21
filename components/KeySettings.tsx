import Icon from "./Icon";

export type Keys = { openai: string; tavily: string };

export default function KeySettings({ keys, change }: { keys: Keys; change: (keys: Keys) => void }) {
  return (
    <div className="keys">
      <div className="row">
        <h2><Icon name="key" /> API keys</h2>
        <button type="button" className="textButton" disabled={!keys.openai && !keys.tavily}
          onClick={() => change({ openai: "", tavily: "" })}>Clear keys</button>
      </div>
      <div className="pair">
        {(["openai", "tavily"] as const).map(provider => (
          <label key={provider}>
            {provider === "openai" ? "OpenAI" : "Tavily"} API key
            <input type="password" autoComplete="off" required spellCheck={false}
              placeholder={provider === "openai" ? "sk-..." : "tvly-..."}
              value={keys[provider]} onChange={e => change({ ...keys, [provider]: e.target.value })} />
          </label>
        ))}
      </div>
      <p className="hint">Keys stay in browser memory and go only to Decidra’s API for your run.</p>
    </div>
  );
}
