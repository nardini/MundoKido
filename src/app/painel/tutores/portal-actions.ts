"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDemoAccount } from "@/lib/demo";
import { INVITE_DAYS, newInviteToken } from "@/lib/portal";
import { requireClinicUser } from "@/lib/session";

export type InviteState = { error?: string; path?: string; expiresAt?: string } | null;

/** Gera um link de convite para o tutor criar (ou ligar) o acesso ao portal. Invalida convites anteriores. */
export async function createPortalInvite(tutorId: string): Promise<InviteState> {
  const user = await requireClinicUser();
  const tutor = await db.tutor.findFirst({ where: { id: tutorId, clinicId: user.clinicId }, select: { id: true, name: true } });
  if (!tutor) return { error: "Tutor não encontrado." };

  const { token, tokenHash } = newInviteToken();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86_400_000);
  await db.$transaction([
    db.portalInvite.deleteMany({ where: { tutorId: tutor.id, usedAt: null } }),
    db.portalInvite.create({ data: { clinicId: user.clinicId, tutorId: tutor.id, tokenHash, expiresAt, createdById: user.id } }),
  ]);
  await audit(user, { action: "CRIAR", entity: "portal", entityId: tutor.id, summary: `Convidou o tutor ${tutor.name} para o portal` });
  revalidatePath(`/painel/tutores/${tutor.id}`);
  return { path: `/portal/convite/${token}`, expiresAt: expiresAt.toISOString() };
}

/** Desliga o acesso do tutor ao portal nesta clínica (a conta continua valendo em outras clínicas). */
export async function revokePortalAccess(formData: FormData) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "RECEPCAO"]);
  const tutorId = z.string().min(1).parse(formData.get("tutorId"));
  const tutor = await db.tutor.findFirst({ where: { id: tutorId, clinicId: user.clinicId }, select: { name: true, portalUser: { select: { email: true } } } });
  // A conta de demonstração do portal fica sempre ligada.
  if (!tutor || (tutor.portalUser && isDemoAccount(tutor.portalUser.email))) return;
  await db.$transaction([
    db.tutor.updateMany({ where: { id: tutorId, clinicId: user.clinicId }, data: { portalUserId: null } }),
    db.portalInvite.deleteMany({ where: { tutorId, clinicId: user.clinicId, usedAt: null } }),
  ]);
  await audit(user, { action: "STATUS", entity: "portal", entityId: tutorId, summary: `Desligou o acesso de ${tutor.name} ao portal` });
  revalidatePath(`/painel/tutores/${tutorId}`);
}
