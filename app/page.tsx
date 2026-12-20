// Session 6 replaces the preview with the interactive decision workflow.
export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-8 sm:px-10">
        <span className="brand" aria-hidden="true" />
        <span className="text-2xl font-bold tracking-tight">Decidra</span>
      </header>
      <main className="mx-auto w-full max-w-5xl px-5 text-center">
        <h1 className="font-semibold">
          Technical decisions,<br />
          backed by <span>sources<br className="sm:hidden" /> you can check.</span>
        </h1>
        <p className="mx-auto mt-7 max-w-xl text-lg leading-relaxed text-slate-600">
          Decidra will turn your technical question into a decision brief with
          numbered citations for every factual claim and clear flags for anything
          the sources can’t support.
        </p>
        <div className="question mx-auto mt-10 flex max-w-2xl flex-col gap-3 p-2 sm:flex-row">
          <input
            className="min-w-0 flex-1 px-4 py-3 placeholder:text-slate-500"
            aria-label="Technical decision question"
            placeholder="What are you deciding?"
            disabled
          />
          <button className="rounded-xl bg-teal-800 px-6 py-3 font-medium text-white" disabled>
            Coming soon
          </button>
        </div>
      </main>
      <div className="branches" aria-hidden="true">
        <div /><div /><div />
      </div>
    </>
  );
}
