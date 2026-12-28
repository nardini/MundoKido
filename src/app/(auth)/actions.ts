"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { DEMO_ACCOUNTS, demoPassword, isDemoEnabled } from "@/lib/demo";
import type { FormState } from "@/lib/form-state";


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

  let role: unknown;
  try {
    const result = await auth.api.signInEmail({ body: parsed.data });
    role = result.user.role;
  } catch (error) {
    if (error instanceof APIError) {
      if (error.status === "FORBIDDEN") return { error: error.message, fields };
      return { error: "E-mail ou senha incorretos.", fields };
    }
    throw error;
  }
  redirect(role === "TUTOR" ? "/portal" : "/painel");
}

/** Entra direto com uma das contas da clínica de demonstração. */
export async function demoSignIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const account = DEMO_ACCOUNTS.find((a) => a.key === formData.get("perfil"));
  if (!account || !(await isDemoEnabled())) return { error: "A demonstração não está disponível." };
  try {
    await auth.api.signInEmail({ body: { email: account.email, password: demoPassword() } });
  } catch (error) {
    if (error instanceof APIError) return { error: "Não foi possível entrar na demonstração agora." };
    throw error;
  }
  redirect(account.key === "tutor" ? "/portal" : "/painel");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/entrar");
}
