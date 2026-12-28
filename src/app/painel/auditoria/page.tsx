import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { DatePicker, Input, Label, Select } from "@/components/ui/form";
import { parseChanges } from "@/lib/audit-diff";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_STYLES,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  auditEntityHref,
  formatAuditValue,
  isAuditEntity,
} from "@/lib/audit-labels";
import { DEFAULT_TZ, addDays, formatDateTime, isDateInput, localToUtc } from "@/lib/dates";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Auditoria" };

const PAGE_SIZE = 50;
const SYSTEM = "sistema";

const text = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim() : "");

export default async function AuditPage({ searchParams }: PageProps<"/painel/auditoria">) {
  const user = await requireUser(["ADMIN_SISTEMA", "ADMIN_CLINICA"]);
  const params = await searchParams;
  const isSystem = user.role === "ADMIN_SISTEMA";
  const tz = user.role === "ADMIN_SISTEMA" ? DEFAULT_TZ : user.timezone;

  const entity = text(params.entidade);
  const action = text(params.acao);
  const personId = text(params.pessoa);
  const entityId = text(params.item);
  const query = text(params.q);
  const from = text(params.de);
  const to = text(params.ate);
  const clinicFilter = isSystem ? text(params.clinica) : "";
  const page = Math.max(1, Number.parseInt(text(params.pagina), 10) || 1);

  // Admin da clínica só vê a própria clínica. Admin do sistema vê tudo (ou filtra).
  const where: Prisma.AuditLogWhereInput = {
    clinicId: isSystem ? (clinicFilter === SYSTEM ? null : clinicFilter || undefined) : user.clinicId,
    ...(isAuditEntity(entity) && { entity }),
    ...((AUDIT_ACTIONS as string[]).includes(action) && { action: action as (typeof AUDIT_ACTIONS)[number] }),
    ...(personId && { userId: personId }),
    ...(entityId && { entityId }),
    ...(query && { summary: { contains: query, mode: "insensitive" as const } }),
    ...((isDateInput(from) || isDateInput(to)) && {
      createdAt: {
        ...(isDateInput(from) && { gte: localToUtc(`${from}T00:00`, tz) }),
        ...(isDateInput(to) && { lt: localToUtc(`${addDays(to, 1)}T00:00`, tz) }),
      },
    }),
  };

  const [rows, total, people, clinics] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    db.auditLog.count({ where }),
    db.user.findMany({
      where: isSystem ? (clinicFilter && clinicFilter !== SYSTEM ? { clinicId: clinicFilter } : {}) : { OR: [{ clinicId: user.clinicId }, { tutorProfiles: { some: { clinicId: user.clinicId } } }] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    isSystem ? db.clinic.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);

  // Mudanças de veterinário/pet guardam o id: mostra o nome.
  const ids = new Set(
    rows.flatMap((r) => parseChanges(r.changes).filter((c) => c.field === "vetId" || c.field === "petId").flatMap((c) => [c.from, c.to])),
  );
  ids.delete(null);
  const idList = [...ids] as string[];
  const [vets, pets] = idList.length
    ? await Promise.all([
        db.user.findMany({ where: { id: { in: idList } }, select: { id: true, name: true } }),
        db.pet.findMany({ where: { id: { in: idList } }, select: { id: true, name: true } }),
      ])
    : [[], []];
  const names = new Map([...vets, ...pets].map((x) => [x.id, x.name]));
  const clinicNames = new Map(clinics.map((c) => [c.id, c.name]));

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(entity || action || personId || entityId || query || from || to || clinicFilter);
  const pageHref = (n: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (typeof value === "string" && value && key !== "pagina") next.set(key, value);
    if (n > 1) next.set("pagina", String(n));
    const qs = next.toString();
    return qs ? `?${qs}` : "?";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoria"
        description={
          isSystem
            ? "Tudo o que foi feito no sistema: quem fez, quando e o que mudou, em todas as clínicas."
            : "Tudo o que a equipe fez no sistema: quem fez, quando e o que mudou."
        }
      />

      <Card className="p-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="search">
          {entityId && <input type="hidden" name="item" value={entityId} />}
          <div className="sm:col-span-2">
            <Label htmlFor="q">Buscar no resumo</Label>
            <Input id="q" name="q" defaultValue={query} placeholder="Nome do tutor, pet, nº da cobrança..." />
          </div>
          <div>
            <Label htmlFor="entidade">Área</Label>
            <Select id="entidade" name="entidade" defaultValue={entity}>
              <option value="">Todas</option>
              {Object.entries(AUDIT_ENTITIES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="acao">Ação</Label>
            <Select id="acao" name="acao" defaultValue={action}>
              <option value="">Todas</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {AUDIT_ACTION_LABELS[a]}
                </option>
              ))}
            </Select>
          </div>
          {isSystem && (
            <div>
              <Label htmlFor="clinica">Clínica</Label>
              <Select id="clinica" name="clinica" defaultValue={clinicFilter}>
                <option value="">Todas</option>
                <option value={SYSTEM}>Ações do sistema</option>
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="pessoa">Pessoa</Label>
            <Select id="pessoa" name="pessoa" defaultValue={personId}>
              <option value="">Todas</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="de">De</Label>
            <DatePicker id="de" name="de" defaultValue={isDateInput(from) ? from : ""} />
          </div>
          <div>
            <Label htmlFor="ate">Até</Label>
            <DatePicker id="ate" name="ate" defaultValue={isDateInput(to) ? to : ""} />
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <button type="submit" className={buttonClasses("primary")}>
              <Search className="size-4" aria-hidden /> Filtrar
            </button>
            {filtered && (
              <Link href="/painel/auditoria" className={buttonClasses("ghost")}>
                <X className="size-4" aria-hidden /> Limpar
              </Link>
            )}
          </div>
        </form>
      </Card>

      {entityId && (
        <p className="text-sm text-slate-600">
          Mostrando só o histórico de um item.{" "}
          <Link href="/painel/auditoria" className="font-medium text-teal-700 hover:underline">
            Ver tudo
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState>{filtered ? "Nenhum registro com esses filtros." : "Nenhuma ação registrada ainda."}</EmptyState>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {rows.map((row) => {
            const changes = parseChanges(row.changes);
            // As páginas dos itens são da clínica: o admin do sistema não abre.
            const href = isSystem ? null : auditEntityHref(row.entity, row.entityId);
            return (
              <div key={row.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
                  <time dateTime={row.createdAt.toISOString()} className="w-32 shrink-0 text-xs text-slate-500 tabular-nums">
                    {formatDateTime(row.createdAt, tz)}
                  </time>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={AUDIT_ACTION_STYLES[row.action]}>{AUDIT_ACTION_LABELS[row.action]}</Badge>
                      <span className="text-xs font-medium tracking-wide text-slate-400 uppercase">
                        {isAuditEntity(row.entity) ? AUDIT_ENTITIES[row.entity] : row.entity}
                      </span>
                      {isSystem && (
                        <span className="text-xs text-slate-400">
                          · {row.clinicId ? (clinicNames.get(row.clinicId) ?? "Clínica removida") : "Sistema"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-900">
                      {href ? (
                        <Link href={href} className="hover:text-teal-700 hover:underline">
                          {row.summary}
                        </Link>
                      ) : (
                        row.summary
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.userName}
                      {row.userRole && ` · ${ROLE_LABELS[row.userRole]}`}
                      {row.ip && ` · IP ${row.ip}`}
                      {row.entityId && row.entity !== "sessao" && (
                        <>
                          {" · "}
                          <Link href={`/painel/auditoria?item=${row.entityId}`} className="text-teal-700 hover:underline">
                            histórico deste item
                          </Link>
                        </>
                      )}
                    </p>
                    {changes.length > 0 && (
                      <details className="group text-sm">
                        <summary className="cursor-pointer text-xs font-medium text-teal-700 select-none hover:underline">
                          {changes.length === 1 ? "1 campo alterado" : `${changes.length} campos alterados`}
                        </summary>
                        <table className="mt-2 w-full max-w-2xl text-left text-xs">
                          <thead className="text-slate-500">
                            <tr>
                              <th className="py-1 pr-3 font-medium">Campo</th>
                              <th className="py-1 pr-3 font-medium">Antes</th>
                              <th className="py-1 font-medium">Depois</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {changes.map((c) => (
                              <tr key={c.field}>
                                <td className="py-1 pr-3 text-slate-600">{c.label}</td>
                                <td className="py-1 pr-3 text-slate-500 line-through decoration-slate-300">
                                  {formatAuditValue(c.field, c.from, { timeZone: tz, names })}
                                </td>
                                <td className="py-1 text-slate-900">{formatAuditValue(c.field, c.to, { timeZone: tz, names })}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </details>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm text-slate-600" aria-label="Páginas">
          <span>
            {total} registros · página {page} de {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={pageHref(page - 1)} className={buttonClasses("secondary", "sm")}>
                <ChevronLeft className="size-4" aria-hidden /> Anterior
              </Link>
            )}
            {page < pages && (
              <Link href={pageHref(page + 1)} className={buttonClasses("secondary", "sm")}>
                Próxima <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
