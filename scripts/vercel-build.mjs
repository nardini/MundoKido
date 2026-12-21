// Build na Vercel.
// Só o deploy de produção aplica as migrações e o seed no banco. Os previews de PR
// apenas compilam: assim um PR ainda não aprovado não muda o banco real, e vários
// previews ao mesmo tempo não lotam as conexões do Supabase.
import { execSync } from "node:child_process";

const run = (command) => execSync(command, { stdio: "inherit" });
const env = process.env.VERCEL_ENV ?? "development";

if (env === "production") {
  run("npx prisma migrate deploy");
  run("npx prisma db seed");
} else {
  console.log(`[vercel-build] Ambiente "${env}": migrações e seed ficam para o deploy de produção.`);
}

run("npx next build");
