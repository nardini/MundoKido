import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/** Cookie com a clínica escolhida no portal, para quem é cliente de mais de uma. */
export const PORTAL_CLINIC_COOKIE = "vetclin-portal-clinica";

/** Quanto tempo um convite para o portal vale. */
export const INVITE_DAYS = 7;

export type PortalLink = {
  tutorId: string;
  tutorName: string;
  clinicId: string;
  clinicName: string;
  clinicSlug: string;
  clinicPhone: string | null;
  clinicAddress: string | null;
  timezone: string;
  onlineBooking: boolean;
  bookingLeadHours: number;
};

export type PortalUser = { id: string; name: string; email: string; links: PortalLink[]; current: PortalLink | null };

/** Conta de tutor logada, com as clínicas (ativas) em que ela tem ficha. Null se não for um tutor. */
export const getPortalUser = cache(async (): Promise<PortalUser | null> => {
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
      tutorProfiles: {
        where: { clinic: { active: true } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          clinic: {
            select: {
              id: true,
              name: true,
              slug: true,
              phone: true,
              address: true,
              timezone: true,
              onlineBooking: true,
              bookingLeadHours: true,
            },
          },
        },
      },
    },
  });
  if (!user || !user.active || user.role !== "TUTOR") return null;

  const links: PortalLink[] = user.tutorProfiles.map((t) => ({
    tutorId: t.id,
    tutorName: t.name,
    clinicId: t.clinic.id,
    clinicName: t.clinic.name,
    clinicSlug: t.clinic.slug,
    clinicPhone: t.clinic.phone,
    clinicAddress: t.clinic.address,
    timezone: t.clinic.timezone,
    onlineBooking: t.clinic.onlineBooking,
    bookingLeadHours: t.clinic.bookingLeadHours,
  }));
  const chosen = (await cookies()).get(PORTAL_CLINIC_COOKIE)?.value;
  const current = links.find((l) => l.clinicId === chosen) ?? links[0] ?? null;

  return { id: user.id, name: user.name, email: user.email, links, current };
});

/** Exige um tutor logado. Pessoas da equipe vão para o painel; sem login, para a tela de entrada. */
export async function requirePortalUser(): Promise<PortalUser> {
  const user = await getPortalUser();
  if (user) return user;
  const session = await auth.api.getSession({ headers: await headers() });
  redirect(session ? "/painel" : "/entrar");
}

/** Exige um tutor logado com ficha na clínica escolhida. */
export async function requirePortalLink(): Promise<PortalUser & { current: PortalLink }> {
  const user = await requirePortalUser();
  if (!user.current) redirect("/portal");
  return user as PortalUser & { current: PortalLink };
}

/** Quem fez a ação, para o log de auditoria: a conta de tutor não tem clínica, então vale a escolhida no portal. */
export function portalActor(user: { id: string; name: string; current: { clinicId: string } }) {
  return { id: user.id, name: user.name, role: "TUTOR" as const, clinicId: user.current.clinicId };
}

/** Gera o código de um convite. O banco guarda só o hash; o código vai no link. */
export function newInviteToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Convite válido (não usado, não vencido) a partir do código do link. */
export async function findValidInvite(token: string) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const invite = await db.portalInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: {
      clinic: { select: { id: true, name: true, active: true } },
      tutor: { select: { id: true, name: true, email: true, portalUserId: true, pets: { where: { active: true }, select: { name: true } } } },
    },
  });
  if (!invite || invite.usedAt || invite.expiresAt < new Date() || !invite.clinic.active) return null;
  return invite;
}
