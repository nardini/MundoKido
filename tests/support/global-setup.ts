import { execSync } from "node:child_process";

/**
 * Prepara o banco dos testes de integração: aplica as migrações que faltam.
 * Os dados são apagados antes de cada teste (tests/support/factories.ts).
 * Usa TEST_DATABASE_URL (nunca o DATABASE_URL de produção).
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "Defina TEST_DATABASE_URL com um banco PostgreSQL só para testes (ex.: postgresql://postgres:postgres@localhost:5432/vetclin_test).",
    );
  }
  if (/supabase|pooler/i.test(url)) {
    throw new Error("TEST_DATABASE_URL aponta para o Supabase. Use um banco local ou do CI: os testes apagam todos os dados.");
  }
  try {
    execSync("npx prisma migrate deploy", {
      stdio: "pipe",
      env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    });
  } catch (error) {
    const out = error as { stdout?: Buffer; stderr?: Buffer };
    console.error(out.stdout?.toString(), out.stderr?.toString());
    throw error;
  }
}
