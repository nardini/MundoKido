// Dados de demonstração: uma clínica fictícia com um usuário de cada perfil.
// Rode com: npx prisma db seed
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const DEMO_PASSWORD = "vetclin123";

const people = [
  { name: "Ana Administradora", email: "admin@vetclin.dev", role: "ADMIN" as const },
  { name: "Bruno Veterinário", email: "vet@vetclin.dev", role: "VETERINARIO" as const },
  { name: "Carla Recepção", email: "recepcao@vetclin.dev", role: "RECEPCAO" as const },
];

async function main() {
  const clinic = await db.clinic.upsert({
    where: { slug: "clinica-demo" },
    update: {},
    create: { name: "Clínica Demo Vet Clin", slug: "clinica-demo", phone: "(11) 0000-0000", email: "contato@vetclin.dev" },
  });

  const password = await hashPassword(DEMO_PASSWORD);

  for (const person of people) {
    const user = await db.user.upsert({
      where: { email: person.email },
      update: { role: person.role, clinicId: clinic.id, active: true },
      create: { id: crypto.randomUUID(), ...person, emailVerified: true, clinicId: clinic.id },
    });
    await db.account.deleteMany({ where: { userId: user.id, providerId: "credential" } });
    await db.account.create({
      data: { id: crypto.randomUUID(), userId: user.id, providerId: "credential", accountId: user.id, password },
    });
  }

  console.log(`Clínica demo pronta. Logins: ${people.map((p) => p.email).join(", ")} (senha: ${DEMO_PASSWORD})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
