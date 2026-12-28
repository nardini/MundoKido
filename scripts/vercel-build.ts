// Build na Vercel: aplica as migrações e o seed no banco do próprio ambiente e compila.
// Produção usa DATABASE_URL; os previews usam só DEV_DATABASE_URL (veja src/lib/database-url.ts).
import { execSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { databaseUrl, isPreview } from "../src/lib/database-url";

const MIGRATE_ATTEMPTS = 3;

async function main() {
  // Sem VERCEL_ENV não dá para saber qual é o banco certo, então é melhor parar.
  if (!process.env.VERCEL_ENV) {
    throw new Error('Falta VERCEL_ENV. Na Vercel, ligue "Automatically expose System Environment Variables".');
  }

  const preview = isPreview();
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: databaseUrl() };
  // O banco de desenvolvimento é só para testes: sempre recebe os dados de demonstração.
  if (preview) env.SEED_DEMO = "true";
  console.log(`[vercel-build] Banco de ${preview ? "desenvolvimento" : "produção"}.`);

  // Vários previews podem migrar ao mesmo tempo; o Prisma deixa um por vez, então os outros tentam de novo.
  for (let attempt = 1; ; attempt++) {
    try {
      execSync("npx prisma migrate deploy", { stdio: "inherit", env });
      break;
    } catch (error) {
      if (!preview || attempt === MIGRATE_ATTEMPTS) throw error;
      await wait(attempt * 10_000);
    }
  }
  execSync("npx prisma db seed", { stdio: "inherit", env });
  execSync("npx next build", { stdio: "inherit" });
}

main().catch((error) => {
  console.error(`[vercel-build] ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
