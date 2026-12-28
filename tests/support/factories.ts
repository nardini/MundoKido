import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import type { ClinicRole } from "@/lib/roles";
import { RedirectError, session } from "./session";

/** Apaga todos os dados (menos o histórico de migrações) entre um teste e outro. */
export async function resetDatabase() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

let counter = 0;
const next = () => ++counter;

export async function createClinic(name = `Clínica ${next()}`) {
  return db.clinic.create({ data: { name, slug: `clinica-${randomUUID().slice(0, 8)}` } });
}

export async function createUser(input: { role: ClinicRole | "ADMIN_SISTEMA"; clinicId?: string | null; name?: string; email?: string }) {
  const n = next();
  return db.user.create({
    data: {
      id: randomUUID(),
      name: input.name ?? `Pessoa ${n}`,
      email: input.email ?? `pessoa${n}-${randomUUID().slice(0, 6)}@teste.dev`,
      role: input.role,
      clinicId: input.role === "ADMIN_SISTEMA" ? null : (input.clinicId ?? null),
    },
  });
}

/** Clínica com admin, veterinário e recepção. */
export async function createClinicTeam(name?: string) {
  const clinic = await createClinic(name);
  const [admin, vet, reception] = await Promise.all([
    createUser({ role: "ADMIN_CLINICA", clinicId: clinic.id, name: "Ana Admin" }),
    createUser({ role: "VETERINARIO", clinicId: clinic.id, name: "Dr. Vítor" }),
    createUser({ role: "RECEPCAO", clinicId: clinic.id, name: "Rita Recepção" }),
  ]);
  return { clinic, admin, vet, reception };
}

export async function createTutor(clinicId: string, data: Partial<{ name: string; phone: string; cpf: string; email: string }> = {}) {
  return db.tutor.create({ data: { clinicId, name: data.name ?? `Tutor ${next()}`, phone: data.phone ?? "(11) 99999-0000", cpf: data.cpf, email: data.email } });
}

export async function createPet(clinicId: string, tutorId: string, name = `Pet ${next()}`) {
  return db.pet.create({ data: { clinicId, tutorId, name, species: "CAO" } });
}

export async function createMedication(clinicId: string, data: Partial<{ name: string; unit: string; salePrice: number }> = {}) {
  return db.medication.create({
    data: { clinicId, name: data.name ?? `Remédio ${next()}`, unit: data.unit ?? "ml", salePrice: data.salePrice ?? null },
  });
}

/** Define quem está logado nas próximas chamadas. */
export function actAs(user: { id: string } | null) {
  session.userId = user?.id ?? null;
}

/** Monta um FormData a partir de um objeto simples. */
export function form(values: Record<string, string | number | boolean | string[] | undefined | null>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => data.append(key, v));
    else data.set(key, String(value));
  }
  return data;
}

/** Executa uma ação que termina em redirect() e devolve o endereço. */
export async function expectRedirect(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RedirectError) return error.url;
    throw error;
  }
  throw new Error("A ação deveria ter redirecionado.");
}

export async function auditRows(clinicId?: string | null) {
  return db.auditLog.findMany({ where: clinicId === undefined ? {} : { clinicId }, orderBy: { createdAt: "asc" } });
}
