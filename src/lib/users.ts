import "server-only";
import { auth } from "@/lib/auth";
import type { ClinicRole } from "@/lib/roles";

/**
 * Cria um usuário com senha (login por e-mail) ligado a uma clínica.
 * Usa os utilitários internos do Better Auth para gerar o hash da senha
 * do mesmo jeito que o login espera.
 */
export async function createUserWithPassword(input: {
  name: string;
  email: string;
  password: string;
  role: ClinicRole;
  clinicId: string;
}) {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();

  const existing = await ctx.internalAdapter.findUserByEmail(email);
  if (existing) {
    throw new Error("Já existe um usuário com este e-mail.");
  }

  const user = await ctx.internalAdapter.createUser({
    name: input.name.trim(),
    email,
    role: input.role,
    clinicId: input.clinicId,
    active: true,
  }, { method: "admin" });

  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(input.password),
  });

  return user;
}

export async function setUserPassword(userId: string, password: string) {
  const ctx = await auth.$context;
  await ctx.internalAdapter.updatePassword(userId, await ctx.password.hash(password));
}

export async function revokeUserSessions(userId: string) {
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(userId);
}

/** Cria a conta de um tutor para o portal. Não pertence a nenhuma clínica: as fichas de tutor apontam para ela. */
export async function createTutorAccount(input: { name: string; email: string; password: string }) {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();
  if (await ctx.internalAdapter.findUserByEmail(email)) {
    throw new Error("Já existe uma conta com este e-mail.");
  }
  const user = await ctx.internalAdapter.createUser(
    { name: input.name.trim(), email, role: "TUTOR", clinicId: null, active: true },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(input.password),
  });
  return user;
}
