import type { AppointmentStatus } from "@/generated/prisma/enums";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { setAppointmentStatus } from "./actions";

const NEXT: Record<AppointmentStatus, { status: AppointmentStatus; label: string; variant: ButtonVariant }[]> = {
  AGENDADA: [
    { status: "CONFIRMADA", label: "Confirmar", variant: "secondary" },
    { status: "FALTOU", label: "Faltou", variant: "ghost" },
    { status: "CANCELADA", label: "Cancelar", variant: "danger" },
  ],
  CONFIRMADA: [
    { status: "CONCLUIDA", label: "Concluir", variant: "secondary" },
    { status: "FALTOU", label: "Faltou", variant: "ghost" },
    { status: "CANCELADA", label: "Cancelar", variant: "danger" },
  ],
  CONCLUIDA: [],
  CANCELADA: [{ status: "AGENDADA", label: "Reabrir", variant: "ghost" }],
  FALTOU: [{ status: "AGENDADA", label: "Reabrir", variant: "ghost" }],
};

export function StatusButtons({ appointmentId, status }: { appointmentId: string; status: AppointmentStatus }) {
  return (
    <div className="flex flex-wrap gap-1">
      {NEXT[status].map((next) => (
        <form key={next.status} action={setAppointmentStatus}>
          <input type="hidden" name="appointmentId" value={appointmentId} />
          <input type="hidden" name="status" value={next.status} />
          <Button type="submit" size="sm" variant={next.variant}>{next.label}</Button>
        </form>
      ))}
    </div>
  );
}
