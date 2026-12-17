import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/card";
import type { StockStatus } from "@/lib/stock";

const STYLES: Record<StockStatus, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  OK: { label: "Ok", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: CheckCircle2 },
  BAIXO: { label: "Baixo", className: "bg-amber-50 text-amber-800 ring-amber-200", icon: AlertTriangle },
  ZERADO: { label: "Sem estoque", className: "bg-red-50 text-red-700 ring-red-200", icon: XCircle },
};

export function StockBadge({ status }: { status: StockStatus }) {
  const { label, className, icon: Icon } = STYLES[status];
  return (
    <Badge className={`gap-1 ${className}`}>
      <Icon className="size-3" aria-hidden /> {label}
    </Badge>
  );
}
