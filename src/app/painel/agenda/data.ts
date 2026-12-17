import "server-only";
import { db } from "@/lib/db";

/** Veterinários ativos da clínica (quem pode ter agenda). */
export function listVets(clinicId: string) {
  return db.user.findMany({
    where: { clinicId, active: true, role: "VETERINARIO" },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/** Pets ativos da clínica, com o nome do tutor, para escolher no agendamento. */
export function listPetOptions(clinicId: string) {
  return db.pet.findMany({
    where: { clinicId, active: true },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, species: true, tutor: { select: { name: true } } },
  });
}
