import Icon from "./Icon";
import type { History } from "./chat";

export default function Sidebar({ history, open, remove }: {
  history: History; open: (id: string) => void; remove: (id?: string) => void;
}) {
  const saved = history.chats.filter(chat => chat.turns.some(turn => !turn.reply));
  return (
    <nav aria-label="Decision history" className="history">
      <button className="quietAction" onClick={() => open("")}><Icon name="plus" />New decision</button>
      <h2>History</h2>
      <div className="recent">
        {!saved.length && <p>Your research conversations will appear here.</p>}
        {saved.map(({ id, updated, turns }) => {
          const title = turns.find(t => !t.reply)!.input.question;
          return (
            <div key={id} className="historyEntry">
              <button title={title} aria-current={history.active === id || undefined} onClick={() => open(id)}>
                <span>{title}</span>
                <small>{new Date(updated).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small>
              </button>
              <button aria-label={"Delete " + title} title="Delete" onClick={() => remove(id)}><Icon name="trash" /></button>
            </div>
          );
        })}
      </div>
      <button disabled={!saved.length} onClick={() => remove()}><Icon name="trash" />Clear all history</button>
    </nav>
  );
}
