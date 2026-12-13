"use client";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <div className="text-xs uppercase tracking-[0.14em] text-bad">Something went wrong</div>
      <h1 className="mt-2 text-2xl font-semibold">The database could not be reached</h1>
      <p className="mt-2 text-sm text-ink-2">ORBIT OS never shows made-up numbers, so this page stays empty until the data loads. {error.digest && <span className="font-mono text-xs">({error.digest})</span>}</p>
      <button onClick={reset} className="mt-6 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-white/5">Try again</button>
    </div>
  );
}
