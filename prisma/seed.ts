// Dados de demonstração: o admin do sistema e uma clínica fictícia com um usuário de cada perfil.
// Rode com: npx prisma db seed
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Em um site publicado, defina SEED_PASSWORD para não usar a senha padrão.
const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "vetclin123";

const people = [
  { name: "Ana Administradora", email: "admin@vetclin.dev", role: "ADMIN_CLINICA" as const },
  { name: "Bruno Veterinário", email: "vet@vetclin.dev", role: "VETERINARIO" as const },
  { name: "Carla Recepção", email: "recepcao@vetclin.dev", role: "RECEPCAO" as const },
];

async function main() {
  // No deploy (Vercel), o seed só roda se SEED_DEMO=true.
  if (process.env.VERCEL && process.env.SEED_DEMO !== "true") {
    console.log("SEED_DEMO não está ativo: pulando os dados de demonstração.");
    return;
  }

  const clinic = await db.clinic.upsert({
    where: { slug: "clinica-demo" },
    update: {},
    create: { name: "Clínica Demo Vet Clin", slug: "clinica-demo", phone: "(11) 0000-0000", email: "contato@vetclin.dev" },
  });

  const password = await hashPassword(DEMO_PASSWORD);

  const accounts = [
    { name: "Sofia Sistema", email: "sistema@vetclin.dev", role: "ADMIN_SISTEMA" as const, clinicId: null },
    ...people.map((person) => ({ ...person, clinicId: clinic.id })),
  ];

  for (const person of accounts) {
    const user = await db.user.upsert({
      where: { email: person.email },
      update: { role: person.role, clinicId: person.clinicId, active: true },
      create: { id: crypto.randomUUID(), ...person, emailVerified: true },
    });
    await db.account.deleteMany({ where: { userId: user.id, providerId: "credential" } });
    await db.account.create({
      data: { id: crypto.randomUUID(), userId: user.id, providerId: "credential", accountId: user.id, password },
    });
  }

  console.log(`Clínica demo pronta. Logins: ${accounts.map((p) => p.email).join(", ")} (senha: ${DEMO_PASSWORD})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
