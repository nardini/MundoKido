import { describe, expect, it } from "vitest";
import { createRecord, registerPrescriptionPrint } from "@/app/painel/prontuario/actions";
import { registerAdjustment, registerEntry, registerExit } from "@/app/painel/estoque/actions";
import { db } from "@/lib/db";
import { actAs, auditRows, createClinicTeam, createMedication, createPet, createTutor, expectRedirect, form } from "../support/factories";

const balance = async (medicationId: string) =>
  Number((await db.stockMovement.aggregate({ where: { medicationId }, _sum: { quantity: true } }))._sum.quantity ?? 0);

describe("estoque", () => {
  it("entrada, saída e ajuste mantêm o saldo certo e ficam na auditoria", async () => {
    const { clinic, admin, reception } = await createClinicTeam();
    const med = await createMedication(clinic.id, { name: "Dipirona", unit: "ml" });

    actAs(reception);
    expect(await registerEntry(null, form({ medicationId: med.id, quantity: "50", lot: "L1", expiresAt: "2027-12-31" }))).toMatchObject({
      success: "Entrada de 50 ml de Dipirona registrada.",
    });
    await registerExit(null, form({ medicationId: med.id, quantity: "5,5", notes: "Frasco quebrado" }));
    expect(await balance(med.id)).toBe(44.5);

    actAs(admin);
    await registerAdjustment(null, form({ medicationId: med.id, counted: "40" }));
    expect(await balance(med.id)).toBe(40);

    const logs = await auditRows(clinic.id);
    expect(logs.map((l) => l.summary)).toEqual([
      "Entrada de 50 ml de Dipirona (lote L1)",
      "Saída de 5.5 ml de Dipirona: Frasco quebrado",
      "Ajustou o saldo de Dipirona para 40 ml (diferença de -4.5)",
    ]);
  });

  it("ajuste de inventário é só do admin da clínica", async () => {
    const { clinic, reception } = await createClinicTeam();
    const med = await createMedication(clinic.id);
    actAs(reception);
    expect(await expectRedirect(registerAdjustment(null, form({ medicationId: med.id, counted: "10" })))).toBe(
      "/painel?erro=sem-permissao",
    );
    expect(await balance(med.id)).toBe(0);
  });

  it("baixa primeiro o lote que vence antes", async () => {
    const { clinic, reception } = await createClinicTeam();
    const med = await createMedication(clinic.id);
    actAs(reception);
    await registerEntry(null, form({ medicationId: med.id, quantity: "10", lot: "TARDE", expiresAt: "2028-01-01" }));
    await registerEntry(null, form({ medicationId: med.id, quantity: "10", lot: "CEDO", expiresAt: "2027-06-01" }));
    await registerExit(null, form({ medicationId: med.id, quantity: "12", notes: "Uso interno" }));

    const batches = await db.stockBatch.findMany({ where: { medicationId: med.id }, orderBy: { lot: "asc" } });
    expect(batches.map((b) => [b.lot, Number(b.quantity)])).toEqual([
      ["CEDO", 0],
      ["TARDE", 8],
    ]);
  });
});

describe("atendimento (prontuário)", () => {
  async function setup() {
    const team = await createClinicTeam();
    const tutor = await createTutor(team.clinic.id);
    const pet = await createPet(team.clinic.id, tutor.id, "Thor");
    const med = await createMedication(team.clinic.id, { name: "Antibiótico", unit: "ml", salePrice: 8 });
    await db.serviceItem.create({ data: { clinicId: team.clinic.id, name: "Consulta", price: 150, isDefault: true } });
    return { ...team, tutor, pet, med };
  }

  const recordForm = (medications: unknown[] = []) =>
    form({ complaint: "Tosse há 3 dias", exam: "", diagnosis: "Traqueíte", treatment: "", weightKg: "30", temperatureC: "39,2", medications: JSON.stringify(medications) });

  it("recepção não registra atendimento", async () => {
    const { reception, pet } = await setup();
    actAs(reception);
    expect(await expectRedirect(createRecord({ petId: pet.id, appointmentId: null }, null, recordForm()))).toBe("/painel?erro=sem-permissao");
    expect(await db.medicalRecord.count()).toBe(0);
  });

  it("registra o atendimento, conclui a consulta, baixa o estoque, gera a cobrança e audita", async () => {
    const { clinic, vet, pet, med } = await setup();
    const appointment = await db.appointment.create({
      data: { clinicId: clinic.id, petId: pet.id, vetId: vet.id, startsAt: new Date("2027-03-10T17:00:00Z"), reason: "Tosse" },
    });
    actAs(vet);

    const url = await expectRedirect(
      createRecord({ petId: pet.id, appointmentId: appointment.id }, null, recordForm([{ medicationId: med.id, dose: "2,5", route: "INTRAMUSCULAR", notes: "" }])),
    );
    const record = await db.medicalRecord.findFirstOrThrow({ where: { petId: pet.id } });
    expect(url).toBe(`/painel/prontuario/${record.id}?novo=1`);

    expect((await db.appointment.findUniqueOrThrow({ where: { id: appointment.id } })).status).toBe("CONCLUIDA");
    expect(Number((await db.pet.findUniqueOrThrow({ where: { id: pet.id } })).weightKg)).toBe(30);
    expect(await balance(med.id)).toBe(-2.5); // sem estoque: fica negativo para a clínica ver

    const charge = await db.charge.findFirstOrThrow({ where: { recordId: record.id }, include: { items: true } });
    expect(Number(charge.total)).toBe(170); // consulta 150 + 2,5 ml × 8
    expect(charge.items).toHaveLength(2);

    const [log] = await auditRows(clinic.id);
    expect(log).toMatchObject({ action: "CRIAR", entity: "prontuario", entityId: record.id, summary: "Registrou atendimento de Thor com 1 medicamento aplicado" });

    await registerPrescriptionPrint(record.id);
    expect((await auditRows(clinic.id)).at(-1)).toMatchObject({ action: "IMPRIMIR", summary: "Imprimiu o receituário de Thor" });
  });

  it("recusa medicamento de outra clínica", async () => {
    const { vet, pet } = await setup();
    const other = await createClinicTeam();
    const foreign = await createMedication(other.clinic.id);
    actAs(vet);
    const result = await createRecord({ petId: pet.id, appointmentId: null }, null, recordForm([{ medicationId: foreign.id, dose: "1", route: "ORAL" }]));
    expect(result?.error).toBe("Algum medicamento não foi encontrado no catálogo.");
  });
});
