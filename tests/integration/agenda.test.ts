import { describe, expect, it } from "vitest";
import { saveAppointment, setAppointmentStatus } from "@/app/painel/agenda/actions";
import { db } from "@/lib/db";
import { actAs, auditRows, createClinicTeam, createPet, createTutor, expectRedirect, form } from "../support/factories";

async function setup() {
  const team = await createClinicTeam();
  const tutor = await createTutor(team.clinic.id);
  const pet = await createPet(team.clinic.id, tutor.id, "Mel");
  return { ...team, pet };
}

const booking = (petId: string, vetId: string, startsAt: string, durationMin = 30) =>
  form({ petId, vetId, startsAt, durationMin, reason: "Vacina anual", notes: "" });

describe("agenda", () => {
  it("marca a consulta no horário da clínica e registra quem marcou", async () => {
    const { clinic, vet, reception, pet } = await setup();
    actAs(reception);

    const url = await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:00")));
    expect(url).toBe("/painel/agenda?visao=dia&data=2027-03-10&marcada=1");

    const appointment = await db.appointment.findFirstOrThrow({ where: { clinicId: clinic.id } });
    // 14:00 em São Paulo (UTC-3) = 17:00 UTC.
    expect(appointment.startsAt.toISOString()).toBe("2027-03-10T17:00:00.000Z");
    expect(appointment.createdById).toBe(reception.id);

    const [log] = await auditRows(clinic.id);
    expect(log).toMatchObject({ action: "CRIAR", entity: "consulta", entityId: appointment.id });
    expect(log.summary).toBe("Marcou consulta de Mel com Dr. Vítor em 10/03/2027, 14:00");
  });

  it("não deixa marcar dois horários sobrepostos para o mesmo veterinário", async () => {
    const { vet, reception, pet } = await setup();
    actAs(reception);
    await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:00", 60)));

    const result = await saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:30"));
    expect(result?.error).toBe("Dr. Vítor já tem uma consulta nesse horário. Escolha outro horário ou outro veterinário.");

    // Logo depois do fim da primeira consulta já pode.
    await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T15:00")));
    expect(await db.appointment.count()).toBe(2);
  });

  it("só aceita veterinário da própria clínica", async () => {
    const { reception, pet } = await setup();
    const other = await createClinicTeam();
    actAs(reception);
    const result = await saveAppointment(null, null, booking(pet.id, other.vet.id, "2027-03-10T14:00"));
    expect(result?.error).toBe("Veterinário não encontrado.");
  });

  it("remarcação guarda o horário antigo e o novo", async () => {
    const { clinic, vet, reception, pet } = await setup();
    actAs(reception);
    await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:00")));
    const appointment = await db.appointment.findFirstOrThrow();

    await saveAppointment(appointment.id, null, booking(pet.id, vet.id, "2027-03-11T09:30"));
    const logs = await auditRows(clinic.id);
    expect(logs[1].action).toBe("EDITAR");
    expect(logs[1].changes).toEqual([
      { field: "startsAt", label: "Data e horário", from: "2027-03-10T17:00:00.000Z", to: "2027-03-11T12:30:00.000Z" },
    ]);
  });

  it("mudança de situação entra na auditoria; repetir a mesma situação não", async () => {
    const { clinic, vet, reception, pet } = await setup();
    actAs(reception);
    await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:00")));
    const appointment = await db.appointment.findFirstOrThrow();

    await setAppointmentStatus(form({ appointmentId: appointment.id, status: "CONFIRMADA" }));
    await setAppointmentStatus(form({ appointmentId: appointment.id, status: "CONFIRMADA" }));

    const logs = (await auditRows(clinic.id)).filter((l) => l.action === "STATUS");
    expect(logs).toHaveLength(1);
    expect(logs[0].summary).toBe("Mudou a consulta de Mel (10/03/2027, 14:00) para Confirmada");
  });

  it("não muda consulta de outra clínica", async () => {
    const { vet, reception, pet } = await setup();
    const other = await createClinicTeam();
    actAs(reception);
    await expectRedirect(saveAppointment(null, null, booking(pet.id, vet.id, "2027-03-10T14:00")));
    const appointment = await db.appointment.findFirstOrThrow();

    actAs(other.reception);
    await setAppointmentStatus(form({ appointmentId: appointment.id, status: "CANCELADA" }));
    expect((await db.appointment.findUniqueOrThrow({ where: { id: appointment.id } })).status).toBe("AGENDADA");
  });
});
