"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { db } from "@/lib/db";
import { createUserWithPassword } from "@/lib/users";
import { slugify } from "@/lib/utils";


function keep(formData: FormData, names: string[]) {
  return Object.fromEntries(names.map((name) => [name, String(formData.get(name) ?? "")]));
}

const signInSchema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  const fields = keep(formData, ["email"]);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  try {
    await auth.api.signInEmail({ body: parsed.data });
  } catch (error) {
    if (error instanceof APIError) {
      if (error.status === "FORBIDDEN") return { error: error.message, fields };
      return { error: "E-mail ou senha incorretos.", fields };
    }
    throw error;
  }
  redirect("/painel");
}

const signUpSchema = z.object({
  clinicName: z.string().trim().min(2, "Informe o nome da clínica."),
  name: z.string().trim().min(2, "Informe seu nome."),
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
});

/** Cadastra uma nova clínica e o seu primeiro usuário (administrador). */
export async function signUpClinic(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  const fields = keep(formData, ["clinicName", "name", "email"]);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { clinicName, name, email, password } = parsed.data;

  const baseSlug = slugify(clinicName) || "clinica";
  const taken = await db.clinic.count({ where: { slug: { startsWith: baseSlug } } });
  const clinic = await db.clinic.create({
    data: { name: clinicName, slug: taken ? `${baseSlug}-${taken + 1}` : baseSlug },
  });

  try {
    await createUserWithPassword({ name, email, password, role: "ADMIN", clinicId: clinic.id });
  } catch (error) {
    await db.clinic.delete({ where: { id: clinic.id } });
    return { error: error instanceof Error ? error.message : "Não foi possível criar a conta.", fields };
  }

  await auth.api.signInEmail({ body: { email, password } });
  redirect("/painel");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/entrar");
}
