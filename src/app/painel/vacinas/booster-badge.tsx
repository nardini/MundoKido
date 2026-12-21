import { Badge } from "@/components/ui/card";
import type { BoosterStatus } from "@/lib/vaccines";

const STYLES: Record<BoosterStatus, string> = {
  ATRASADO: "bg-red-50 text-red-700 ring-red-200",
  PROXIMO: "bg-amber-50 text-amber-800 ring-amber-200",
  EM_DIA: "bg-teal-50 text-teal-800 ring-teal-200",
  APLICADO: "bg-slate-50 text-slate-600 ring-slate-200",
  SEM_REFORCO: "bg-slate-50 text-slate-500 ring-slate-200",
};

/** Situação do reforço de uma dose. `days` = dias até o reforço (negativo se atrasado). */
export function BoosterBadge({ status, days }: { status: BoosterStatus; days?: number | null }) {
  let label: string;
  switch (status) {
    case "ATRASADO":
      label = days !== undefined && days !== null ? `Atrasado há ${-days} ${-days === 1 ? "dia" : "dias"}` : "Atrasado";
      break;
    case "PROXIMO":
      label = days === 0 ? "Vence hoje" : days !== undefined && days !== null ? `Em ${days} ${days === 1 ? "dia" : "dias"}` : "Em breve";
      break;
    case "EM_DIA":
      label = "Em dia";
      break;
    case "APLICADO":
      label = "Reforço aplicado";
      break;
    default:
      label = "Sem reforço";
  }
  return <Badge className={STYLES[status]}>{label}</Badge>;
}
