import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { isRole } from "@/lib/roles";

const appUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  appName: "Vet Clin",
  // Aceita o endereço configurado e os endereços da Vercel (produção e previews).
  baseURL: {
    allowedHosts: [new URL(appUrl).host, "localhost:3000", "*.vercel.app"],
    fallback: appUrl,
  },
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Contas são criadas pelo cadastro de clínica ou pelo administrador, nunca pelo endpoint público.
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Guarda a sessão num cookie assinado por 5 minutos: evita uma consulta ao banco a cada página.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  user: {
    additionalFields: {
      role: { type: "string", required: true, input: false, defaultValue: "RECEPCAO" },
      clinicId: { type: "string", required: false, input: false },
      active: { type: "boolean", required: true, input: false, defaultValue: true },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Usuários desativados pelo administrador não conseguem entrar.
        before: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { active: true, clinic: { select: { active: true } } },
          });
          if (!user?.active) {
            throw new APIError("FORBIDDEN", { message: "Usuário desativado. Fale com o administrador da clínica." });
          }
          if (user.clinic && !user.clinic.active) {
            throw new APIError("FORBIDDEN", { message: "O acesso desta clínica está suspenso." });
          }
        },
        // Cada login entra no log de auditoria.
        after: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { id: true, name: true, role: true, clinicId: true },
          });
          if (!user || !isRole(user.role)) return;
          await audit(user, {
            action: "ENTRAR",
            entity: "sessao",
            entityId: user.id,
            summary: "Entrou no sistema",
            ip: session.ipAddress || undefined,
          });
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
