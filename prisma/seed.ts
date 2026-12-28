// Dados de demonstração: o admin do sistema e uma clínica fictícia com um usuário de cada perfil.
// Rode com: npx prisma db seed
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { refreshDemoClinic } from "../src/lib/demo-data";
import { seedFinance } from "./seed-finance";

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
  if (!clinic.address) {
    await db.clinic.update({ where: { id: clinic.id }, data: { address: "Rua dos Exemplos, 123, Vila Demonstração, São Paulo - SP" } });
  }

  const password = await hashPassword(DEMO_PASSWORD);

  const accounts = [
    { name: "Sofia Sistema", email: "sistema@vetclin.dev", role: "ADMIN_SISTEMA" as const, clinicId: null },
    ...people.map((person) => ({ ...person, clinicId: clinic.id })),
    // Conta do portal do tutor: não pertence a nenhuma clínica, fica ligada à ficha da Mariana.
    { name: "Mariana Souza", email: "tutor@vetclin.dev", role: "TUTOR" as const, clinicId: null },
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
  await linkDemoTutor(clinic.id);
  await seedStock(clinic.id);
  await seedHistory(clinic.id);
  await seedExtras(clinic.id);
  await refreshDemoClinic(db);
  await seedFinance(db, clinic.id);
  await seedVaccines(clinic.id);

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

/** Liga a conta tutor@vetclin.dev à ficha da Mariana, para a demonstração do portal do tutor. */
async function linkDemoTutor(clinicId: string) {
  const account = await db.user.findUniqueOrThrow({ where: { email: "tutor@vetclin.dev" } });
  const tutor = await db.tutor.findFirst({ where: { clinicId, email: "mariana@exemplo.com" } });
  if (!tutor) return;
  await db.tutor.updateMany({ where: { clinicId, portalUserId: account.id, id: { not: tutor.id } }, data: { portalUserId: null } });
  await db.tutor.update({ where: { id: tutor.id }, data: { portalUserId: account.id } });
}

/** Estoque de exemplo (só se a clínica demo ainda não tiver nenhum lote). */
async function seedStock(clinicId: string) {
  if (await db.stockBatch.count({ where: { clinicId } })) return;
  const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@vetclin.dev" } });
  const inDays = (days: number) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + days);
    return date;
  };
  // [produto, quantidade, mínimo, lote, validade em dias]
  const stock: [string, number, number, string, number][] = [
    ["Dipirona", 400, 100, "DP-2291", 240],
    ["Meloxicam", 8, 10, "MX-118", 20],
    ["Vacina V10", 12, 5, "V10-5530", 120],
    ["Vacina antirrábica", 3, 5, "AR-7781", 90],
    ["Vermífugo", 30, 10, "VM-3302", -5],
    ["Amoxicilina", 40, 20, "AM-9910", 300],
  ];
  for (const [name, quantity, minStock, lot, days] of stock) {
    const medication = await db.medication.findFirst({ where: { clinicId, name } });
    if (!medication) continue;
    const category = name.startsWith("Vacina") ? "VACINA" : "MEDICAMENTO";
    await db.medication.update({ where: { id: medication.id }, data: { minStock, category } });
    const batch = await db.stockBatch.create({
      data: { clinicId, medicationId: medication.id, lot, expiresAt: inDays(days), initialQuantity: quantity, quantity },
    });
    await db.stockMovement.create({
      data: { clinicId, medicationId: medication.id, batchId: batch.id, userId: admin.id, type: "ENTRADA", quantity, notes: "Estoque inicial" },
    });
  }
  await db.medication.createMany({
    data: [{ clinicId, name: "Seringa 3 ml", category: "MATERIAL", unit: "unidade", minStock: 50 }],
    skipDuplicates: true,
  });
}

/** Ficha da equipe, horário de funcionamento, feriados e um medicamento similar (só preenche o que falta). */
async function seedExtras(clinicId: string) {
  const profiles: Record<string, object> = {
    "admin@vetclin.dev": { cpf: "303.221.175-18", phone: "(11) 91234-0001", specialty: "Gestão da clínica", city: "São Paulo", state: "SP" },
    "vet@vetclin.dev": {
      cpf: "391.980.496-15",
      phone: "(11) 91234-0002",
      crmv: "12345",
      crmvUf: "SP",
      specialty: "Clínica geral de pequenos animais",
      emergencyName: "Marina Exemplo",
      emergencyRelation: "Irmã",
      emergencyPhone: "(11) 98888-0002",
      city: "São Paulo",
      state: "SP",
    },
    "recepcao@vetclin.dev": { cpf: "086.469.232-31", phone: "(11) 91234-0003", specialty: "Recepcionista", city: "São Paulo", state: "SP" },
  };
  for (const [email, data] of Object.entries(profiles)) {
    await db.user.updateMany({ where: { email, clinicId, cpf: null }, data });
  }

  if (!(await db.openingHours.count({ where: { clinicId } }))) {
    await db.openingHours.createMany({
      data: [
        { clinicId, weekday: 0, open: false, opensAt: "08:00", closesAt: "12:00" },
        ...[1, 2, 3, 4, 5].map((weekday) => ({ clinicId, weekday, open: true, opensAt: "08:00", closesAt: "18:00" })),
        { clinicId, weekday: 6, open: true, opensAt: "08:00", closesAt: "13:00" },
      ],
    });
  }

  if (!(await db.specialDay.count({ where: { clinicId } }))) {
    const year = new Date().getUTCFullYear();
    const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
    await db.specialDay.createMany({
      data: [
        { clinicId, date: day(year, 12, 24), open: true, opensAt: "08:00", closesAt: "12:00", note: "Véspera de Natal" },
        { clinicId, date: day(year, 12, 25), open: false, note: "Natal" },
        { clinicId, date: day(year, 12, 31), open: true, opensAt: "08:00", closesAt: "12:00", note: "Véspera de Ano-novo" },
        { clinicId, date: day(year + 1, 1, 1), open: false, note: "Ano-novo" },
      ],
      skipDuplicates: true,
    });
  }

  // Carprofeno como similar do Meloxicam (ambos anti-inflamatórios).
  const meloxicam = await db.medication.findFirst({ where: { clinicId, name: "Meloxicam" } });
  if (meloxicam && !(await db.medication.findFirst({ where: { clinicId, name: "Carprofeno" } }))) {
    const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@vetclin.dev" } });
    const carprofeno = await db.medication.create({
      data: { clinicId, name: "Carprofeno", activeIngredient: "Carprofeno", presentation: "Comprimido 75 mg", unit: "comprimido", minStock: 10 },
    });
    const expiresAt = new Date();
    expiresAt.setUTCHours(0, 0, 0, 0);
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 200);
    const batch = await db.stockBatch.create({
      data: { clinicId, medicationId: carprofeno.id, lot: "CP-4410", expiresAt, initialQuantity: 28, quantity: 28 },
    });
    await db.stockMovement.create({
      data: { clinicId, medicationId: carprofeno.id, batchId: batch.id, userId: admin.id, type: "ENTRADA", quantity: 28, notes: "Estoque inicial" },
    });
    await db.medicationSimilar.createMany({
      data: [
        { medicationId: meloxicam.id, similarId: carprofeno.id },
        { medicationId: carprofeno.id, similarId: meloxicam.id },
      ],
      skipDuplicates: true,
    });
  }
}

/** Consultas dos últimos 30 dias, para o painel do administrador ter o que mostrar. */
async function seedHistory(clinicId: string) {
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
  if (await db.appointment.count({ where: { clinicId, startsAt: { lt: threeDaysAgo } } })) return;
  const vet = await db.user.findUniqueOrThrow({ where: { email: "vet@vetclin.dev" } });
  const pets = await db.pet.findMany({ where: { clinicId }, select: { id: true } });
  if (pets.length === 0) return;
  const reasons = ["Consulta de rotina", "Vacinação", "Retorno", "Coceira", "Vômito", "Check-up"];
  const statuses = ["CONCLUIDA", "CONCLUIDA", "CONCLUIDA", "CONCLUIDA", "FALTOU", "CANCELADA"] as const;
  const data = [];
  for (let day = 4; day <= 29; day++) {
    const count = (day * 7) % 4; // 0 a 3 consultas por dia, variando
    for (let i = 0; i < count; i++) {
      const startsAt = new Date(Date.now() - day * 86_400_000);
      startsAt.setUTCHours(12 + i * 2, 0, 0, 0); // 9h, 11h, 13h em São Paulo
      data.push({
        clinicId,
        petId: pets[(day + i) % pets.length].id,
        vetId: vet.id,
        startsAt,
        reason: reasons[(day + i) % reasons.length],
        status: statuses[(day * 3 + i) % statuses.length],
      });
    }
  }
  await db.appointment.createMany({ data });
}

/** Carteira de vacinação de exemplo, com um reforço atrasado e outro chegando (só se ainda não houver doses de outra clínica). */
async function seedVaccines(clinicId: string) {
  if (await db.vaccination.count({ where: { clinicId, external: true } })) return;
  const vet = await db.user.findUniqueOrThrow({ where: { email: "vet@vetclin.dev" } });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const day = (offset: number) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date;
  };

  // Vacinas do catálogo com reforço anual.
  await db.medication.updateMany({ where: { clinicId, category: "VACINA", boosterDays: null }, data: { boosterDays: 365 } });
  const v10 = await db.medication.findFirst({ where: { clinicId, name: "Vacina V10" } });
  const rabies = await db.medication.findFirst({ where: { clinicId, name: "Vacina antirrábica" } });

  // Vacinas aplicadas nos atendimentos do seed entram na carteira (no banco que já existia, a migração fez isso).
  const missing = await db.medicationAdministration.findMany({
    where: { clinicId, medication: { category: "VACINA" }, vaccination: null },
    include: { medication: true, record: true },
  });
  for (const a of missing) {
    const appliedAt = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(a.record.date)}T00:00:00Z`);
    await db.vaccination.create({
      data: { clinicId, petId: a.record.petId, medicationId: a.medicationId, name: a.medication.name, appliedAt, vetId: a.record.vetId, administrationId: a.id, createdById: a.record.vetId },
    });
  }

  // Doses vindas de atendimentos ganham o reforço de 1 ano.
  const fromRecords = await db.vaccination.findMany({ where: { clinicId, nextDoseAt: null, administrationId: { not: null } } });
  for (const dose of fromRecords) {
    const next = new Date(dose.appliedAt);
    next.setUTCDate(next.getUTCDate() + 365);
    await db.vaccination.update({ where: { id: dose.id }, data: { nextDoseAt: next } });
  }

  const pet = (name: string) => db.pet.findFirst({ where: { clinicId, name }, select: { id: true } });
  const [thor, mia, pacoca] = await Promise.all([pet("Thor"), pet("Mia"), pet("Paçoca")]);
  const data = [];
  if (thor && v10) {
    // Dose do ano passado: o reforço já foi aplicado no atendimento de ontem.
    data.push({ clinicId, petId: thor.id, medicationId: v10.id, name: v10.name, appliedAt: day(-366), nextDoseAt: day(-1), lot: "V10-4120", vetId: vet.id });
  }
  if (mia) {
    data.push({ clinicId, petId: mia.id, name: "Vacina V4 felina", appliedAt: day(-377), nextDoseAt: day(-12), external: true, externalPlace: "Clínica anterior da tutora", manufacturer: "Exemplo Saúde Animal" });
  }
  if (pacoca && v10 && rabies) {
    data.push(
      { clinicId, petId: pacoca.id, medicationId: v10.id, name: v10.name, appliedAt: day(-355), nextDoseAt: day(10), lot: "V10-4120", vetId: vet.id },
      { clinicId, petId: pacoca.id, medicationId: rabies.id, name: rabies.name, appliedAt: day(-300), nextDoseAt: day(65), external: true, externalPlace: "Campanha municipal de vacinação" },
    );
  }
  if (data.length) await db.vaccination.createMany({ data: data.map((d) => ({ ...d, createdById: vet.id })) });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
