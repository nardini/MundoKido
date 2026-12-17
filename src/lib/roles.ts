export const ROLES = ["ADMIN", "VETERINARIO", "RECEPCAO"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrador",
  VETERINARIO: "Veterinário",
  RECEPCAO: "Recepção",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
