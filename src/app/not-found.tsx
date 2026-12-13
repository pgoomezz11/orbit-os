import Link from "next/link";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <div className="text-xs uppercase tracking-[0.14em] text-accent">404</div>
      <h1 className="mt-2 text-2xl font-semibold">Nothing in this orbit</h1>
      <p className="mt-2 text-sm text-ink-2">The page or ORBIT ID does not exist. IDs are permanent, so a valid ID — even a merged one — always resolves.</p>
      <Link href="/contacts" className="mt-6 inline-block rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-white/5">Browse customers</Link>
    </div>
  );
}
