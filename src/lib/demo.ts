import "server-only";
import { db } from "@/lib/db";

/** Contas da clínica de demonstração (criadas pelo seed). */
export const DEMO_ACCOUNTS = [
  { key: "admin", email: "admin@vetclin.dev", label: "Admin da clínica", description: "Vê tudo: painel, equipe, horários e estoque" },
  { key: "vet", email: "vet@vetclin.dev", label: "Veterinário", description: "Agenda, atendimento e prontuário" },
  { key: "recepcao", email: "recepcao@vetclin.dev", label: "Recepção", description: "Agenda, tutores, pets e estoque" },
  { key: "tutor", email: "tutor@vetclin.dev", label: "Tutor (portal)", description: "Histórico dos pets e agendamento online" },
] as const;

export type DemoKey = (typeof DEMO_ACCOUNTS)[number]["key"];

export const DEMO_CLINIC_SLUG = "clinica-demo";

/** Senha das contas de demonstração: a mesma usada pelo seed. */
export function demoPassword() {
  return process.env.SEED_PASSWORD ?? "vetclin123";
}

/**
 * O acesso rápido à demonstração fica ligado enquanto a clínica demo existir e estiver ativa.
 * Para desligar num site com clínicas reais, defina DEMO_LOGIN=false.
 */
export async function isDemoEnabled() {
  if (process.env.DEMO_LOGIN === "false") return false;
  const clinic = await db.clinic.findUnique({ where: { slug: DEMO_CLINIC_SLUG }, select: { active: true } });
  return Boolean(clinic?.active);
}

/** As contas da demonstração ficam protegidas: ninguém troca senha, perfil, e-mail ou desativa. */
export function isDemoAccount(email: string) {
  return process.env.DEMO_LOGIN !== "false" && DEMO_ACCOUNTS.some((a) => a.email === email);
}
