import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";

export const auth = betterAuth({
  appName: "Vet Clin",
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
      },
    },
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
