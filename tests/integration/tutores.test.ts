import { describe, expect, it } from "vitest";
import { saveTutor, savePet, togglePetActive } from "@/app/painel/tutores/actions";
import { db } from "@/lib/db";
import { actAs, auditRows, createClinicTeam, createPet, createTutor, expectRedirect, form } from "../support/factories";

const tutorForm = (overrides: Record<string, string> = {}) =>
  form({ name: "Maria Souza", phone: "11987654321", email: "MARIA@exemplo.com", cpf: "", address: "", notes: "", ...overrides });

describe("cadastro de tutores", () => {
  it("cria o tutor na clínica de quem está logado e registra na auditoria", async () => {
    const { clinic, reception } = await createClinicTeam();
    actAs(reception);

    const url = await expectRedirect(saveTutor(null, null, tutorForm()));
    const tutor = await db.tutor.findFirstOrThrow({ where: { clinicId: clinic.id } });
    expect(url).toBe(`/painel/tutores/${tutor.id}?novo=1`);
    expect(tutor).toMatchObject({ name: "Maria Souza", phone: "(11) 98765-4321", email: "maria@exemplo.com" });

    const [log] = await auditRows(clinic.id);
    expect(log).toMatchObject({
      action: "CRIAR",
      entity: "tutor",
      entityId: tutor.id,
      userId: reception.id,
      userName: reception.name,
      userRole: "RECEPCAO",
      summary: "Cadastrou o tutor Maria Souza",
      ip: "203.0.113.7",
    });
  });

  it("ao editar, guarda só os campos que mudaram (antes e depois)", async () => {
    const { clinic, admin } = await createClinicTeam();
    const tutor = await createTutor(clinic.id, { name: "Maria Souza", phone: "(11) 98765-4321" });
    actAs(admin);

    const result = await saveTutor(tutor.id, null, tutorForm({ phone: "11912345678", email: "" }));
    expect(result).toMatchObject({ success: "Dados do tutor salvos." });

    const [log] = await auditRows(clinic.id);
    expect(log.action).toBe("EDITAR");
    expect(log.changes).toEqual([{ field: "phone", label: "Telefone", from: "(11) 98765-4321", to: "(11) 91234-5678" }]);
  });

  it("não registra nada quando a edição não muda nenhum campo", async () => {
    const { clinic, admin } = await createClinicTeam();
    const tutor = await createTutor(clinic.id, { name: "Maria Souza", phone: "(11) 98765-4321" });
    actAs(admin);

    await saveTutor(tutor.id, null, tutorForm({ email: "" }));
    expect(await auditRows(clinic.id)).toHaveLength(0);
  });

  it("não deixa editar tutor de outra clínica", async () => {
    const own = await createClinicTeam();
    const other = await createClinicTeam();
    const foreign = await createTutor(other.clinic.id, { name: "Tutor de Fora" });
    actAs(own.admin);

    const result = await saveTutor(foreign.id, null, tutorForm({ name: "Invasor" }));
    expect(result).toEqual({ error: "Tutor não encontrado." });
    expect((await db.tutor.findUniqueOrThrow({ where: { id: foreign.id } })).name).toBe("Tutor de Fora");
    expect(await auditRows()).toHaveLength(0);
  });

  it("recusa CPF inválido e CPF repetido na mesma clínica", async () => {
    const { clinic, reception } = await createClinicTeam();
    await createTutor(clinic.id, { name: "Primeiro", cpf: "529.982.247-25" });
    actAs(reception);

    expect(await saveTutor(null, null, tutorForm({ cpf: "111.111.111-11" }))).toMatchObject({ error: "CPF inválido. Confira os números." });
    expect(await saveTutor(null, null, tutorForm({ cpf: "52998224725" }))).toMatchObject({
      error: "Já existe um tutor com este CPF: Primeiro.",
    });
  });

  it("exige login", async () => {
    actAs(null);
    expect(await expectRedirect(saveTutor(null, null, tutorForm()))).toBe("/entrar");
  });
});

describe("cadastro de pets", () => {
  it("cadastra, edita e inativa o pet, com cada passo na auditoria", async () => {
    const { clinic, reception } = await createClinicTeam();
    const tutor = await createTutor(clinic.id);
    actAs(reception);

    const petForm = (extra: Record<string, string> = {}) =>
      form({ name: "Rex", species: "CAO", sex: "MACHO", breed: "", color: "", birthDate: "", weightKg: "", notes: "", ...extra });

    expect(await savePet({ tutorId: tutor.id, petId: null }, null, petForm())).toMatchObject({ success: "Rex foi cadastrado(a)." });
    const pet = await db.pet.findFirstOrThrow({ where: { tutorId: tutor.id } });

    await savePet({ tutorId: tutor.id, petId: pet.id }, null, petForm({ weightKg: "12,5", breed: "Vira-lata" }));
    await togglePetActive(form({ petId: pet.id }));

    const logs = await auditRows(clinic.id);
    expect(logs.map((l) => [l.action, l.summary])).toEqual([
      ["CRIAR", "Cadastrou o pet Rex"],
      ["EDITAR", "Editou o pet Rex"],
      ["STATUS", "Marcou o pet Rex como inativo"],
    ]);
    expect(logs[1].changes).toEqual([
      { field: "breed", label: "Raça", from: null, to: "Vira-lata" },
      { field: "weightKg", label: "Peso (kg)", from: null, to: "12.5" },
    ]);
  });

  it("não aceita dois pets com o mesmo nome para o mesmo tutor", async () => {
    const { clinic, reception } = await createClinicTeam();
    const tutor = await createTutor(clinic.id);
    await createPet(clinic.id, tutor.id, "Rex");
    actAs(reception);

    const result = await savePet({ tutorId: tutor.id, petId: null }, null, form({ name: "rex", species: "GATO", sex: "FEMEA" }));
    expect(result).toMatchObject({ error: "Este tutor já tem um pet chamado Rex." });
  });
});
