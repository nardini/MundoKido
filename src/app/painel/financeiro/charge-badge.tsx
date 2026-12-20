import type { ChargeStatus } from "@/generated/prisma/enums";
import { CHARGE_STATUS_LABELS, CHARGE_STATUS_STYLES } from "@/lib/finance-labels";
import { cn } from "@/lib/utils";

export function ChargeBadge({ status, late }: { status: ChargeStatus; late?: boolean }) {
  if (late) {
    return <span className="inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">Atrasada</span>;
  }
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", CHARGE_STATUS_STYLES[status])}>
      {CHARGE_STATUS_LABELS[status]}
    </span>
  );
}
