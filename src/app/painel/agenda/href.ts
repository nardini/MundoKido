export type AgendaView = "mes" | "semana" | "dia";

export function agendaHref(view: AgendaView, day: string, vet?: string, consulta?: string) {
  const params = new URLSearchParams({ visao: view, data: day });
  if (vet) params.set("vet", vet);
  if (consulta) params.set("consulta", consulta);
  return `/painel/agenda?${params}`;
}

export function groupBy<T>(list: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}
