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

  await seedClinicData(clinic.id);

  console.log(`Clínica demo pronta. Logins: ${accounts.map((p) => p.email).join(", ")} (senha: ${DEMO_PASSWORD})`);
}

/** Tutores, pets, medicamentos e consultas de exemplo (só se a clínica demo ainda não tiver tutores). */
async function seedClinicData(clinicId: string) {
  if (await db.tutor.count({ where: { clinicId } })) return;

  const vet = await db.user.findUniqueOrThrow({ where: { email: "vet@vetclin.dev" } });
  const reception = await db.user.findUniqueOrThrow({ where: { email: "recepcao@vetclin.dev" } });

  const medications = await Promise.all(
    [
      { name: "Dipirona", activeIngredient: "Dipirona sódica", presentation: "Gotas 500 mg/ml", unit: "gota" },
      { name: "Meloxicam", activeIngredient: "Meloxicam", presentation: "Injetável 2 mg/ml", unit: "ml" },
      { name: "Vacina V10", activeIngredient: null, presentation: "Dose única", unit: "dose" },
      { name: "Vacina antirrábica", activeIngredient: null, presentation: "Dose única", unit: "dose" },
      { name: "Vermífugo", activeIngredient: "Praziquantel + pirantel", presentation: "Comprimido", unit: "comprimido" },
      { name: "Amoxicilina", activeIngredient: "Amoxicilina + clavulanato", presentation: "Comprimido 250 mg", unit: "comprimido" },
    ].map((m) => db.medication.create({ data: { ...m, clinicId } })),
  );

  const tutors = [
    { name: "Mariana Souza", phone: "(11) 91234-5678", email: "mariana@exemplo.com", pets: [
      { name: "Thor", species: "CAO" as const, breed: "Labrador", sex: "MACHO" as const, birthDate: "2020-03-10", weightKg: 31.5 },
      { name: "Mia", species: "GATO" as const, breed: "SRD", sex: "FEMEA" as const, birthDate: "2022-07-01", weightKg: 4.2 },
    ] },
    { name: "Rafael Lima", phone: "(11) 99876-5432", email: null, pets: [
      { name: "Paçoca", species: "CAO" as const, breed: "Shih-tzu", sex: "FEMEA" as const, birthDate: "2019-11-22", weightKg: 6.8 },
    ] },
    { name: "Juliana Prado", phone: "(11) 95555-1212", email: "juliana@exemplo.com", pets: [
      { name: "Kiwi", species: "AVE" as const, breed: "Calopsita", sex: "MACHO" as const, birthDate: "2023-01-15", weightKg: 0.09 },
    ] },
  ];

  const pets = [];
  for (const { pets: tutorPets, ...tutor } of tutors) {
    const created = await db.tutor.create({ data: { ...tutor, clinicId } });
    for (const pet of tutorPets) {
      pets.push(
        await db.pet.create({
          data: { ...pet, birthDate: new Date(`${pet.birthDate}T00:00:00Z`), tutorId: created.id, clinicId },
        }),
      );
    }
  }

  // Horários de hoje no fuso de São Paulo (UTC-3).
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const at = (time: string, dayOffset = 0) => {
    const date = new Date(`${today}T${time}:00-03:00`);
    date.setUTCDate(date.getUTCDate() + dayOffset);
    return date;
  };

  // Um atendimento já feito ontem, com medicamentos aplicados.
  const past = await db.appointment.create({
    data: { clinicId, petId: pets[0].id, vetId: vet.id, createdById: reception.id, startsAt: at("10:00", -1), reason: "Vacinação anual", status: "CONCLUIDA" },
  });
  await db.medicalRecord.create({
    data: {
      clinicId,
      petId: pets[0].id,
      vetId: vet.id,
      appointmentId: past.id,
      date: at("10:10", -1),
      complaint: "Vacinação anual. Tutora relata que o animal está ativo e se alimentando bem.",
      exam: "Mucosas normocoradas, sem alterações na ausculta.",
      diagnosis: "Animal saudável.",
      treatment: "Vacinas aplicadas. Retorno em 1 ano.",
      weightKg: 31.5,
      temperatureC: 38.6,
      administrations: {
        create: [
          { clinicId, medicationId: medications[2].id, dose: 1, route: "SUBCUTANEA" },
          { clinicId, medicationId: medications[3].id, dose: 1, route: "SUBCUTANEA" },
        ],
      },
    },
  });

  await db.appointment.createMany({
    data: [
      { clinicId, petId: pets[2].id, vetId: vet.id, createdById: reception.id, startsAt: at("09:00"), reason: "Vômito há 2 dias", status: "CONFIRMADA" },
      { clinicId, petId: pets[1].id, vetId: vet.id, createdById: reception.id, startsAt: at("11:30"), reason: "Castração: avaliação pré-cirúrgica" },
      { clinicId, petId: pets[3].id, vetId: vet.id, createdById: reception.id, startsAt: at("15:00"), durationMin: 20, reason: "Corte de unhas e bico" },
      { clinicId, petId: pets[0].id, vetId: vet.id, createdById: reception.id, startsAt: at("14:00", 1), reason: "Retorno" },
    ],
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
