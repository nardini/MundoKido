import "server-only";
import { headers } from "next/headers";
import type { AuditAction, Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { AuditChange } from "@/lib/audit-diff";
import type { AuditEntity } from "@/lib/audit-labels";

export { diffChanges } from "@/lib/audit-diff";

/** Quem fez a ação (a pessoa logada). */
export type AuditActor = { id: string; name: string; role: Role; clinicId: string | null };

export type AuditEntry = {
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string | null;
  /** Frase curta, em português, que aparece na lista: "Editou o tutor Maria Souza". */
  summary: string;
  changes?: AuditChange[] | null;
  /** Clínica do item, quando for diferente da clínica de quem fez (ex.: admin do sistema). */
  clinicId?: string | null;
  ip?: string | null;
};

async function requestIp() {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  } catch {
    return null; // fora de uma requisição (seed, cron, testes)
  }
}

/**
 * Guarda uma linha no log de auditoria. Nunca derruba a ação principal:
 * se o log falhar, o erro só vai para o console do servidor.
 * Edições sem nenhuma mudança real não são registradas.
 */
export async function audit(actor: AuditActor, entry: AuditEntry) {
  if (entry.action === "EDITAR" && entry.changes && entry.changes.length === 0) return;
  try {
    await db.auditLog.create({
      data: {
        clinicId: entry.clinicId !== undefined ? entry.clinicId : actor.clinicId,
        userId: actor.id,
        userName: actor.name,
        userRole: actor.role,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        summary: entry.summary.slice(0, 500),
        changes: entry.changes?.length ? entry.changes : undefined,
        ip: entry.ip !== undefined ? entry.ip : await requestIp(),
      },
    });
  } catch (error) {
    console.error("[auditoria] não foi possível registrar:", error);
  }
}
