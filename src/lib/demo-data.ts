/**
 * Mantém a clínica de demonstração com cara de "viva": consultas nos próximos dias
 * e as consultas que já passaram com um desfecho. Usado pelo seed e pela rotina diária (cron).
 * Só mexe na clínica demo. Imports relativos para o seed (fora do Next) também conseguir usar.
 */
import type { PrismaClient } from "../generated/prisma/client";

const DAY = 86_400_000;
const REASONS = ["Consulta de rotina", "Vacinação", "Retorno", "Coceira e queda de pelo", "Check-up anual", "Vômito há 2 dias", "Corte de unhas"];

/** Dia "YYYY-MM-DD" em São Paulo, `offset` dias a partir de hoje. */
function spDay(offset: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + offset * DAY));
}

/** Horário local de São Paulo (UTC-3, sem horário de verão) para UTC. */
function spTime(day: string, time: string) {
  return new Date(`${day}T${time}:00-03:00`);
}

export async function refreshDemoClinic(db: PrismaClient, slug = "clinica-demo") {
  const clinic = await db.clinic.findUnique({ where: { slug }, select: { id: true } });
  if (!clinic) return { skipped: true };
  const clinicId = clinic.id;

  const [vet, reception, pets, hours] = await Promise.all([
    db.user.findFirst({ where: { clinicId, role: "VETERINARIO", active: true }, orderBy: { createdAt: "asc" } }),
    db.user.findFirst({ where: { clinicId, role: "RECEPCAO", active: true } }),
    db.pet.findMany({ where: { clinicId, active: true }, select: { id: true }, orderBy: { createdAt: "asc" } }),
    db.openingHours.findMany({ where: { clinicId } }),
  ]);
  if (!vet || pets.length === 0) return { skipped: true };

  // 1) Consultas que já passaram e ficaram em aberto ganham um desfecho.
  const today = spDay(0);
  const startOfToday = spTime(today, "00:00");
  const stale = await db.appointment.findMany({
    where: { clinicId, status: { in: ["AGENDADA", "CONFIRMADA"] }, startsAt: { lt: startOfToday } },
    select: { id: true, startsAt: true, reason: true, petId: true, pet: { select: { name: true, tutorId: true } } },
    orderBy: { startsAt: "asc" },
  });
  const consulta = await db.serviceItem.findFirst({ where: { clinicId, isDefault: true, active: true } });
  for (const [index, a] of stale.entries()) {
    const done = index % 5 !== 4;
    await db.appointment.update({ where: { id: a.id }, data: { status: done ? "CONCLUIDA" : "FALTOU" } });
    // Consulta concluída gera cobrança; quase todas pagas na hora, algumas ficam em aberto para a recepção.
    if (done && consulta && reception) {
      await db.$transaction(async (tx) => {
        const last = await tx.charge.aggregate({ where: { clinicId }, _max: { number: true } });
        const lastReceipt = await tx.payment.aggregate({ where: { clinicId }, _max: { receiptNumber: true } });
        const paid = index % 4 !== 1;
        await tx.charge.create({
          data: {
            clinicId,
            number: (last._max.number ?? 0) + 1,
            tutorId: a.pet.tutorId,
            petId: a.petId,
            appointmentId: a.id,
            description: `Atendimento de ${a.pet.name} · ${a.reason}`,
            createdById: reception.id,
            createdAt: a.startsAt,
            total: consulta.price,
            paid: paid ? consulta.price : 0,
            status: paid ? "PAGA" : "ABERTA",
            items: { create: { kind: "SERVICO", serviceId: consulta.id, description: consulta.name, quantity: 1, unitPrice: consulta.price, total: consulta.price } },
            ...(paid && {
              payments: {
                create: {
                  clinicId,
                  receiptNumber: (lastReceipt._max.receiptNumber ?? 0) + 1,
                  amount: consulta.price,
                  method: index % 3 === 0 ? "DINHEIRO" : "PIX",
                  paidAt: new Date(a.startsAt.getTime() + 40 * 60_000),
                  receivedById: reception.id,
                },
              },
            }),
          },
        });
      });
    }
  }

  // 2) Próximos 14 dias: cada dia útil sem consulta ganha de 1 a 3.
  const openDays = new Map(hours.map((h) => [h.weekday, h]));
  const created = [];
  for (let offset = 0; offset <= 14; offset++) {
    const day = spDay(offset);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const h = openDays.get(weekday);
    const open = h ? h.open : weekday >= 1 && weekday <= 5;
    if (!open) continue;
    const from = spTime(day, "00:00");
    const to = new Date(from.getTime() + DAY);
    if (await db.appointment.count({ where: { clinicId, startsAt: { gte: from, lt: to } } })) continue;

    const opensAt = Number((h?.opensAt ?? "08:00").slice(0, 2));
    const closesAt = Number((h?.closesAt ?? "18:00").slice(0, 2));
    const count = 1 + ((offset * 5 + weekday) % 3);
    for (let i = 0; i < count; i++) {
      const hour = opensAt + 1 + i * 2;
      if (hour >= closesAt) break;
      if (offset === 0 && hour <= Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()))) continue;
      created.push({
        clinicId,
        petId: pets[(offset * 3 + i) % pets.length].id,
        vetId: vet.id,
        createdById: reception?.id ?? null,
        startsAt: spTime(day, `${String(hour).padStart(2, "0")}:${i % 2 ? "30" : "00"}`),
        durationMin: 30,
        reason: REASONS[(offset + i * 2) % REASONS.length],
        status: offset <= 2 && i === 0 ? ("CONFIRMADA" as const) : ("AGENDADA" as const),
      });
    }
  }
  if (created.length) await db.appointment.createMany({ data: created });

  return { closed: stale.length, created: created.length };
}
