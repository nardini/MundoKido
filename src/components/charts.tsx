/**
 * Gráficos simples em SVG/CSS, sem biblioteca.
 * Uma série só, na cor da marca; cada barra mostra o valor ao passar o mouse e tem rótulo acessível.
 */

export function DailyBars({
  data,
  label,
}: {
  data: { day: string; label: string; value: number }[];
  label: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const width = 600;
  const height = 160;
  const gap = 2;
  const barWidth = width / data.length - gap;
  const ticks = [0, Math.ceil(max / 2), max];

  return (
    <figure className="space-y-2">
      <svg viewBox={`0 -8 ${width + 28} ${height + 28}`} className="w-full" role="img" aria-label={label}>
        {ticks.map((t) => {
          const y = height - (t / max) * height;
          return (
            <g key={t}>
              <line x1={28} x2={width + 28} y1={y} y2={y} className="stroke-slate-200" strokeWidth={1} />
              <text x={22} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">{t}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * height;
          const x = 28 + i * (barWidth + gap);
          return (
            <g key={d.day} className="group">
              <rect x={x} y={0} width={barWidth + gap} height={height} className="fill-transparent" />
              {d.value > 0 && (
                <path
                  d={roundedTop(x, height - h, barWidth, h, Math.min(4, barWidth / 2, h))}
                  className="fill-teal-600 transition-colors group-hover:fill-teal-800"
                />
              )}
              <title>{`${d.label}: ${d.value}`}</title>
              {(i === 0 || i === data.length - 1 || (i % 7 === 0 && data.length - 1 - i > 3)) && (
                <text x={x + barWidth / 2} y={height + 14} textAnchor="middle" className="fill-slate-500 text-[10px]">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <details className="text-xs text-slate-500">
        <summary className="cursor-pointer">Ver em tabela</summary>
        <table className="mt-2 w-full max-w-xs">
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <td className="py-0.5">{d.label}</td>
                <td className="py-0.5 text-right tabular-nums">{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

export function BarList({ items, empty }: { items: { label: string; value: number; display?: string }[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label} className="space-y-1" title={`${item.label}: ${item.display ?? item.value}`}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{item.label}</span>
            <span className="shrink-0 font-medium tabular-nums text-slate-900">{item.display ?? item.value}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-teal-600" style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
