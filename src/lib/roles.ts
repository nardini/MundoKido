/** Perfis da equipe (quem entra no painel). Tutores (TUTOR) entram só no portal do tutor. */
export const ROLES = ["ADMIN_SISTEMA", "ADMIN_CLINICA", "VETERINARIO", "RECEPCAO"] as const;
export type Role = (typeof ROLES)[number];

/** Perfis que existem dentro de uma clínica (os que o admin da clínica pode atribuir). */
export const CLINIC_ROLES = ["ADMIN_CLINICA", "VETERINARIO", "RECEPCAO"] as const;
export type ClinicRole = (typeof CLINIC_ROLES)[number];

export const ROLE_LABELS: Record<Role | "TUTOR", string> = {
  ADMIN_SISTEMA: "Admin do sistema",
  ADMIN_CLINICA: "Admin da clínica",
  VETERINARIO: "Veterinário",
  RECEPCAO: "Recepção",
  TUTOR: "Tutor",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isClinicRole(value: unknown): value is ClinicRole {
  return typeof value === "string" && (CLINIC_ROLES as readonly string[]).includes(value);
}
