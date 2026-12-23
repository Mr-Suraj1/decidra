import Link from "next/link";
import Icon from "./Icon";

export const repository = "https://github.com/Mr-Suraj1/decidra";

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  try { localStorage.setItem("decidra-theme", theme); }
  catch { /* The current page can still switch when storage is disabled. */ }
}

export function LandingLinks() {
  return <>
    <a href="#how-it-works">How it works</a>
    <a href="#benchmark">Benchmark</a>
    <a href="#faq">FAQ</a>
  </>;
}

export function GitHub() {
  return <a className="github" href={repository} target="_blank" rel="noopener noreferrer">GitHub <Icon name="link" /></a>;
}

export default function Header({ app, toggleHistory }: { app?: boolean; toggleHistory?: () => void }) {
  return (
    <header>
      <div className="containerInner navigation">
        {app && <button className="historyToggle" title="Toggle history" aria-label="Toggle history" onClick={toggleHistory}><Icon name="menu" /></button>}
        <Link className="wordmark" href="/" aria-label="Decidra">
          <span aria-hidden="true">Dec<span className="stem">ı<svg viewBox="0 0 16 12">
            <path d="m1 5 4.5 4.5L14.5 1" stroke="currentColor" fill="none" strokeWidth="3" />
          </svg></span>dra</span>
        </Link>
        {!app && <nav aria-label="Sections"><LandingLinks /></nav>}
        <div className="row headerTools">
          <GitHub />
          {!app && <Link className="primary" href="/app" prefetch={false}>Start a decision</Link>}
          <button type="button" className="themeToggle" onClick={toggleTheme}>
            <span className="toDark"><Icon name="moon" /><span className="sr-only">Dark mode</span></span>
            <span className="toLight"><Icon name="sun" /><span className="sr-only">Light mode</span></span>
          </button>
        </div>
      </div>
    </header>
  );
}
