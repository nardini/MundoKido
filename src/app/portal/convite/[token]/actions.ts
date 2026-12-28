"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formFields } from "@/lib/forms";
import { PORTAL_CLINIC_COOKIE, findValidInvite, portalActor } from "@/lib/portal";
import { createTutorAccount } from "@/lib/users";

const newSchema = z
  .object({
    name: z.string().trim().min(2, "Informe seu nome."),
    email: z.email("Informe um e-mail válido.").transform((v) => v.toLowerCase()),
    password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, "As senhas não conferem.");

const existingSchema = z.object({
  email: z.email("Informe um e-mail válido.").transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Informe a senha."),
});

/** Aceita o convite: cria a conta do tutor (ou usa a que ele já tem) e liga à ficha da clínica. */
export async function acceptInvite(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const fields = formFields(formData, ["mode", "name", "email"]);
  const invite = await findValidInvite(token);
  if (!invite) return { error: "Este convite não vale mais. Peça um novo link à clínica.", fields };

  let userId: string;
  if (fields.mode === "existente") {
    const parsed = existingSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
    const account = await db.user.findUnique({ where: { email: parsed.data.email }, select: { role: true } });
    if (account && account.role !== "TUTOR") {
      return { error: "Este e-mail é de uma conta da equipe de uma clínica. Use outro e-mail para o portal.", fields };
    }
    try {
      const result = await auth.api.signInEmail({ body: parsed.data });
      userId = result.user.id;
    } catch (error) {
      if (error instanceof APIError) {
        if (error.status === "FORBIDDEN") return { error: error.message, fields };
        return { error: "E-mail ou senha incorretos.", fields };
      }
      throw error;
    }
  } else {
    const parsed = newSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
    const existing = await db.user.findUnique({ where: { email: parsed.data.email }, select: { role: true } });
    if (existing) {
      return {
        error:
          existing.role === "TUTOR"
            ? "Você já tem uma conta no portal com este e-mail. Escolha \"Já tenho conta\" e entre com a sua senha."
            : "Este e-mail é de uma conta da equipe de uma clínica. Use outro e-mail para o portal.",
        fields,
      };
    }
    const user = await createTutorAccount(parsed.data);
    userId = user.id;
  }

  const other = await db.tutor.findFirst({
    where: { clinicId: invite.clinicId, portalUserId: userId, id: { not: invite.tutorId } },
    select: { id: true },
  });
  if (other) {
    return { error: "Esta conta já está ligada a outro cadastro de tutor nesta clínica. Fale com a recepção.", fields };
  }

  const used = await db.$transaction(async (tx) => {
    const { count } = await tx.portalInvite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) return false;
    await tx.tutor.update({ where: { id: invite.tutorId }, data: { portalUserId: userId } });
    return true;
  });
  if (!used) return { error: "Este convite acabou de ser usado. Peça um novo link à clínica.", fields };

  const account = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true } });
  await audit(portalActor({ ...account, current: { clinicId: invite.clinicId } }), {
    action: "STATUS",
    entity: "portal",
    entityId: invite.tutorId,
    summary: `Aceitou o convite e ligou o portal à ficha de ${invite.tutor.name}`,
  });

  if (fields.mode !== "existente") {
    const password = String(formData.get("password"));
    await auth.api.signInEmail({ body: { email: fields.email.trim().toLowerCase(), password } });
  }

  (await cookies()).set(PORTAL_CLINIC_COOKIE, invite.clinicId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/portal?bemvindo=1");
}

