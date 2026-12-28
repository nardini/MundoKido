import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isRole, type ClinicRole, type Role } from "@/lib/roles";

type BaseUser = { id: string; name: string; email: string };

/** Admin do sistema: não pertence a nenhuma clínica. */
export type SystemUser = BaseUser & { role: "ADMIN_SISTEMA"; clinicId: null; clinicName: null };
/** Pessoa da equipe de uma clínica. */
export type ClinicUser = BaseUser & { role: ClinicRole; clinicId: string; clinicName: string; timezone: string };
export type CurrentUser = SystemUser | ClinicUser;

/** Lê a sessão atual (uma vez por requisição). Retorna null se não houver login válido. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      clinicId: true,
      clinic: { select: { name: true, active: true, timezone: true } },
    },
  });
  if (!user || !user.active || !isRole(user.role)) return null;

  const base = { id: user.id, name: user.name, email: user.email };
  if (user.role === "ADMIN_SISTEMA") {
    return { ...base, role: "ADMIN_SISTEMA", clinicId: null, clinicName: null };
  }
  if (!user.clinicId || !user.clinic?.active) return null;
  return { ...base, role: user.role, clinicId: user.clinicId, clinicName: user.clinic.name, timezone: user.clinic.timezone };
});

/** Exige login. Opcionalmente exige um dos perfis informados. */
export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    // Tutores logados têm o próprio portal: não entram no painel da equipe.
    const session = await auth.api.getSession({ headers: await headers() });
    redirect(session?.user.role === "TUTOR" ? "/portal" : "/entrar");
  }
  if (roles && !roles.includes(user.role)) redirect("/painel?erro=sem-permissao");
  return user;
}

/** Exige o admin do sistema. */
export async function requireSystemAdmin(): Promise<SystemUser> {
  const user = await requireUser(["ADMIN_SISTEMA"]);
  return user as SystemUser;
}

/** Exige uma pessoa de clínica, opcionalmente com um dos perfis informados. */
export async function requireClinicUser(roles?: ClinicRole[]): Promise<ClinicUser> {
  const user = await requireUser(roles);
  if (user.role === "ADMIN_SISTEMA") redirect("/painel?erro=sem-permissao");
  return user;
}
