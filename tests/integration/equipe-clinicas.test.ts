import { describe, expect, it } from "vitest";
import { createClinic, toggleClinicActive } from "@/app/painel/clinicas/actions";
import { changeRole, resetPassword, toggleActive, updateTeamMember } from "@/app/painel/usuarios/actions";
import { db } from "@/lib/db";
import { createUserWithPassword, revokeUserSessions } from "@/lib/users";
import { actAs, auditRows, createClinicTeam, createUser, expectRedirect, form } from "../support/factories";
import { vi } from "vitest";

describe("equipe", () => {
  it("só o admin da clínica gerencia a equipe", async () => {
    const { vet, reception } = await createClinicTeam();
    actAs(reception);
    expect(await expectRedirect(changeRole(form({ userId: vet.id, role: "ADMIN_CLINICA" })))).toBe("/painel?erro=sem-permissao");
    expect((await db.user.findUniqueOrThrow({ where: { id: vet.id } })).role).toBe("VETERINARIO");
  });

  it("troca de perfil e desativação ficam na auditoria e derrubam a sessão", async () => {
    const { clinic, admin, reception } = await createClinicTeam();
    actAs(admin);

    await changeRole(form({ userId: reception.id, role: "VETERINARIO" }));
    await toggleActive(form({ userId: reception.id }));

    const logs = await auditRows(clinic.id);
    expect(logs.map((l) => [l.action, l.summary])).toEqual([
      ["EDITAR", "Mudou o perfil de Rita Recepção para Veterinário"],
      ["STATUS", "Desativou o acesso de Rita Recepção"],
    ]);
    expect(logs[0].changes).toEqual([{ field: "role", label: "Perfil", from: "RECEPCAO", to: "VETERINARIO" }]);
    expect(revokeUserSessions).toHaveBeenCalledWith(reception.id);
  });

  it("o admin não muda o próprio perfil nem se desativa", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    await changeRole(form({ userId: admin.id, role: "RECEPCAO" }));
    await toggleActive(form({ userId: admin.id }));
    expect(await db.user.findUniqueOrThrow({ where: { id: admin.id } })).toMatchObject({ role: "ADMIN_CLINICA", active: true });
  });

  it("não mexe em pessoa de outra clínica", async () => {
    const { admin } = await createClinicTeam();
    const other = await createClinicTeam();
    actAs(admin);
    await toggleActive(form({ userId: other.vet.id }));
    expect((await db.user.findUniqueOrThrow({ where: { id: other.vet.id } })).active).toBe(true);
    expect(await resetPassword(null, form({ userId: other.vet.id, password: "senha-nova-123" }))).toEqual({ error: "Usuário não encontrado." });
  });

  it("a troca de senha é registrada sem guardar a senha", async () => {
    const { clinic, admin, vet } = await createClinicTeam();
    actAs(admin);
    expect(await resetPassword(null, form({ userId: vet.id, password: "senha-super-secreta" }))).toEqual({ success: "Senha alterada." });
    const [log] = await auditRows(clinic.id);
    expect(log.summary).toBe("Trocou a senha de Dr. Vítor");
    expect(JSON.stringify(log)).not.toContain("senha-super-secreta");
    expect(log.changes).toEqual([{ field: "password", label: "password", from: "(alterado)", to: "(alterado)" }]);
  });

  it("edição do cadastro lista os campos alterados", async () => {
    const { clinic, admin, vet } = await createClinicTeam();
    actAs(admin);
    const result = await updateTeamMember(
      vet.id,
      null,
      form({ name: "Dr. Vítor Lima", email: vet.email, role: "VETERINARIO", cpf: "529.982.247-25", phone: "11988887777", crmv: "12345", crmvUf: "SP" }),
    );
    expect(result).toMatchObject({ success: "Cadastro atualizado." });
    const [log] = await auditRows(clinic.id);
    expect(log.changes).toEqual(expect.arrayContaining([expect.objectContaining({ field: "name", from: "Dr. Vítor", to: "Dr. Vítor Lima" })]));
  });
});

describe("clínicas (admin do sistema)", () => {
  it("cadastrar e suspender clínica fica na auditoria da própria clínica", async () => {
    const sys = await createUser({ role: "ADMIN_SISTEMA", name: "Dona do Sistema" });
    vi.mocked(createUserWithPassword).mockResolvedValueOnce({ id: "x" } as never);
    actAs(sys);

    const result = await createClinic(
      null,
      form({ clinicName: "Clínica Bicho Feliz", adminName: "Bruno", adminEmail: "bruno@bichofeliz.dev", adminPassword: "senha-provisoria" }),
    );
    expect(result?.success).toContain("Clínica Bicho Feliz foi cadastrada");
    const clinic = await db.clinic.findFirstOrThrow({ where: { name: "Clínica Bicho Feliz" } });

    await toggleClinicActive(form({ clinicId: clinic.id }));
    const logs = await auditRows(clinic.id);
    expect(logs.map((l) => [l.action, l.userName, l.userRole])).toEqual([
      ["CRIAR", "Dona do Sistema", "ADMIN_SISTEMA"],
      ["STATUS", "Dona do Sistema", "ADMIN_SISTEMA"],
    ]);
    expect(logs[1].summary).toBe("Suspendeu o acesso da clínica Clínica Bicho Feliz");
  });

  it("admin da clínica não cadastra clínicas", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    expect(await expectRedirect(createClinic(null, form({ clinicName: "X" })))).toBe("/painel?erro=sem-permissao");
  });
});
