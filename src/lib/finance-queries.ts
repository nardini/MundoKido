import "server-only";
import { db } from "@/lib/db";
import { todayIn } from "@/lib/dates";
import { allocateInstallments } from "@/lib/finance";

/** Cobranças no fiado com alguma parcela vencida e não paga. */
export async function overdueInstallments(clinicId: string, timezone: string) {
  const today = todayIn(timezone);
  const charges = await db.charge.findMany({
    where: {
      clinicId,
      status: { in: ["ABERTA", "PARCIAL"] },
      installments: { some: { dueDate: { lt: new Date(`${today}T00:00:00Z`) } } },
    },
    select: {
      id: true,
      number: true,
      paid: true,
      tutor: { select: { id: true, name: true } },
      installments: { select: { id: true, number: true, dueDate: true, amount: true } },
    },
  });
  return charges
    .map((c) => {
      const late = allocateInstallments(c.installments, Number(c.paid), today).filter((i) => i.overdue);
      return { ...c, late, lateAmount: late.reduce((s, i) => s + i.amount - i.paid, 0) };
    })
    .filter((c) => c.late.length > 0)
    .sort((a, b) => a.late[0].dueDate.getTime() - b.late[0].dueDate.getTime());
}

/** Saldo devedor de um tutor (cobranças em aberto ou parciais). */
export async function tutorBalance(clinicId: string, tutorId: string) {
  const open = await db.charge.aggregate({
    where: { clinicId, tutorId, status: { in: ["ABERTA", "PARCIAL"] } },
    _sum: { total: true, paid: true },
  });
  return Number(open._sum.total ?? 0) - Number(open._sum.paid ?? 0);
}
