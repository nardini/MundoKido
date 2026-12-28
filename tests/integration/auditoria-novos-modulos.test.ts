import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createExpense, deleteExpense, payExpense, unpayExpense } from "@/app/painel/financeiro/despesas/actions";
import { saveBookingSettings } from "@/app/painel/horarios/actions";
import { createPortalInvite, revokePortalAccess } from "@/app/painel/tutores/portal-actions";
import { deleteVaccination, saveVaccination } from "@/app/painel/vacinas/actions";
import { bookOnline, cancelOnline } from "@/app/portal/(app)/actions";
import { acceptInvite } from "@/app/portal/convite/[token]/actions";
import { auth } from "@/lib/auth";
import { getAvailableSlots } from "@/lib/booking";
import { db } from "@/lib/db";
import { actAs, auditRows, createClinicTeam, createPet, createTutor, expectRedirect, form } from "../support/factories";

const lines = async (clinicId: string) => (await auditRows(clinicId)).map((l) => [l.action, l.entity, l.summary.replace(/\u00a0/g, " ")]);

async function createPortalAccount(tutorId?: string) {
  const account = await db.user.create({
    data: { id: randomUUID(), name: "Tina Tutora", email: `${randomUUID()}@teste.dev`, role: "TUTOR" },
  });
  if (tutorId) await db.tutor.update({ where: { id: tutorId }, data: { portalUserId: account.id } });
  return account;
}

describe("auditoria de contas a pagar", () => {
  it("registra lançar, pagar, desfazer e excluir", async () => {
    const { clinic, admin } = await createClinicTeam();
    actAs(admin);
    const result = await createExpense(
      null,
      form({ description: "Aluguel", category: "ALUGUEL", supplier: "", amount: "1.500,00", dueDate: "2026-12-10", repeat: 3, notes: "" }),
    );
    expect(result).toHaveProperty("success");
    const first = await db.expense.findFirstOrThrow({ where: { clinicId: clinic.id }, orderBy: { dueDate: "asc" } });

    await payExpense(first.id, null, form({ paidAt: "2026-12-09", paidMethod: "PIX" }));
    await unpayExpense(form({ expenseId: first.id }));
    await unpayExpense(form({ expenseId: first.id })); // já está em aberto: não registra de novo
    await deleteExpense(form({ expenseId: first.id, proximas: "1" }));

    expect(await lines(clinic.id)).toEqual([
      ["CRIAR", "conta", "Lançou a conta Aluguel de R$ 1.500,00, por 3 meses a partir de 10/12/2026"],
      ["STATUS", "conta", "Pagou a conta Aluguel de R$ 1.500,00 (PIX)"],
      ["STATUS", "conta", "Desfez o pagamento da conta Aluguel de R$ 1.500,00"],
      ["EXCLUIR", "conta", "Excluiu a conta Aluguel de R$ 1.500,00 com vencimento em 10/12/2026 e as seguintes da série (3 contas)"],
    ]);
  });

  it("não mexe nem registra conta de outra clínica", async () => {
    const own = await createClinicTeam();
    const other = await createClinicTeam();
    const expense = await db.expense.create({
      data: { clinicId: other.clinic.id, description: "Luz", category: "OUTROS", amount: 10, dueDate: new Date("2026-12-10"), paidAt: new Date("2026-12-09") },
    });
    actAs(own.admin);
    await unpayExpense(form({ expenseId: expense.id }));
    expect((await db.expense.findUniqueOrThrow({ where: { id: expense.id } })).paidAt).not.toBeNull();
    expect(await auditRows()).toHaveLength(0);
  });
});

describe("auditoria de vacinas registradas à mão", () => {
  it("registra criar, editar (só o que mudou) e apagar", async () => {
    const { clinic, vet } = await createClinicTeam();
    const pet = await createPet(clinic.id, (await createTutor(clinic.id)).id, "Rex");
    actAs(vet);
    const dose = (extra = {}) => form({ name: "V10", appliedAt: "2026-01-10", nextDoseAt: "", lot: "", external: "on", externalPlace: "", ...extra });

    await saveVaccination({ petId: pet.id, vaccinationId: null }, null, dose());
    const saved = await db.vaccination.findFirstOrThrow({ where: { petId: pet.id } });
    await saveVaccination({ petId: pet.id, vaccinationId: saved.id }, null, dose({ lot: "L1", nextDoseAt: "2027-01-10" }));
    await expectRedirect(deleteVaccination(form({ vaccinationId: saved.id })));

    expect(await lines(clinic.id)).toEqual([
      ["CRIAR", "vacina", "Registrou a vacina V10 na carteira de Rex (outra clínica)"],
      ["EDITAR", "vacina", "Editou a vacina V10 de Rex"],
      ["EXCLUIR", "vacina", "Apagou a vacina V10 da carteira de Rex"],
    ]);
    expect((await auditRows(clinic.id))[1].changes).toEqual([
      { field: "nextDoseAt", label: "Reforço", from: null, to: "2027-01-10" },
      { field: "lot", label: "Lote", from: null, to: "L1" },
    ]);
  });
});

describe("auditoria do portal do tutor", () => {
  it("registra convite (sem o código), aceite e desligamento", async () => {
    const { clinic, reception } = await createClinicTeam();
    const tutor = await createTutor(clinic.id, { name: "Tina" });
    actAs(reception);
    const token = (await createPortalInvite(tutor.id))!.path!.split("/").pop()!;

    const account = await createPortalAccount();
    Object.assign(auth.api, { signInEmail: vi.fn(async () => ({ user: { id: account.id } })) });
    await expectRedirect(acceptInvite(token, null, form({ mode: "existente", email: account.email, password: "segredo123" })));
    await revokePortalAccess(form({ tutorId: tutor.id }));

    expect(await lines(clinic.id)).toEqual([
      ["CRIAR", "portal", "Convidou o tutor Tina para o portal"],
      ["STATUS", "portal", "Aceitou o convite e ligou o portal à ficha de Tina"],
      ["STATUS", "portal", "Desligou o acesso de Tina ao portal"],
    ]);
    const rows = await auditRows(clinic.id);
    expect(rows[1]).toMatchObject({ userId: account.id, userRole: "TUTOR" });
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("registra marcar e desmarcar consulta na clínica escolhida, em nome do tutor", async () => {
    const { clinic, admin } = await createClinicTeam();
    const tutor = await createTutor(clinic.id);
    const pet = await createPet(clinic.id, tutor.id, "Mia");
    actAs(admin);
    await saveBookingSettings(null, form({ onlineBooking: "on", bookingLeadHours: 1 }));

    // Primeiro horário livre a partir de daqui a dois dias.
    let day = "";
    let time = "";
    for (let i = 2; i < 12 && !time; i++) {
      day = new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10);
      time = (await getAvailableSlots({ clinicId: clinic.id, timezone: clinic.timezone, leadHours: 1, day, vetId: null })).slots[0]?.time ?? "";
    }
    const account = await createPortalAccount(tutor.id);
    actAs(account);
    expect(await expectRedirect(bookOnline(null, form({ petId: pet.id, day, time, reason: "Vacina" })))).toBe("/portal?marcada=1");
    const appointment = await db.appointment.findFirstOrThrow({ where: { petId: pet.id } });
    expect(await expectRedirect(cancelOnline(form({ appointmentId: appointment.id })))).toBe("/portal?desmarcada=1");

    const rows = await auditRows(clinic.id);
    expect(rows.map((r) => [r.action, r.entity, r.userName])).toEqual([
      ["EDITAR", "horario", "Ana Admin"],
      ["CRIAR", "consulta", "Tina Tutora"],
      ["STATUS", "consulta", "Tina Tutora"],
    ]);
    expect(rows[1].summary).toContain("Marcou pelo portal a consulta de Mia com");
    expect(rows[2]).toMatchObject({ entityId: appointment.id, userRole: "TUTOR", ip: "203.0.113.7" });
  });
});
