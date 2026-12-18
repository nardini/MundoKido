/** Esqueleto mostrado na hora em que a pessoa clica, enquanto a página carrega. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando">
      <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-teal-100">
        <div className="animate-progress h-full w-2/5 bg-teal-600" />
      </div>
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
    </div>
  );
}
