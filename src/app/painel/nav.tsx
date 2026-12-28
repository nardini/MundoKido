"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  Clock,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  PackageSearch,
  PawPrint,
  Pill,
  Stethoscope,
  Syringe,
  UserCog,
  Wallet,
  Receipt,
  Tags,
  Banknote,
  Landmark,
  History,
  FileMinus,
  ChartNoAxesColumn,
  ChartColumn,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CLINIC_ROLES, type Role } from "@/lib/roles";

const CLINIC: Role[] = [...CLINIC_ROLES];
const VET_ADMIN: Role[] = ["ADMIN_CLINICA", "VETERINARIO"];

type Item = {
  href?: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Role[];
  /** Outras rotas que também marcam o item como ativo. */
  also?: string[];
  /** Só fica ativo na própria rota (não nas sub-rotas), fora as de `also`. */
  exact?: boolean;
  children?: Item[];
};

const items: Item[] = [
  { href: "/painel", label: "Visão geral", icon: LayoutDashboard },
  { href: "/painel/clinicas", label: "Clínicas", icon: Building2, roles: ["ADMIN_SISTEMA"] },
  {
    href: "/painel/agenda",
    label: "Agenda",
    icon: CalendarDays,
    roles: CLINIC,
    children: [
      { href: "/painel/vacinas", label: "Reforços de vacina", icon: Syringe },
      { href: "/painel/horarios", label: "Horários", icon: Clock, roles: ["ADMIN_CLINICA"] },
    ],
  },
  {
    label: "Cadastros",
    icon: FolderOpen,
    roles: CLINIC,
    children: [
      {
        href: "/painel/tutores",
        label: "Tutores e pets",
        icon: PawPrint,
        also: ["/painel/pets"],
        children: [{ href: "/painel/prontuario", label: "Prontuário", icon: Stethoscope, roles: VET_ADMIN }],
      },
      { href: "/painel/usuarios", label: "Equipe", icon: UserCog, roles: ["ADMIN_CLINICA"] },
    ],
  },
  {
    href: "/painel/estoque",
    label: "Estoque",
    icon: PackageSearch,
    roles: CLINIC,
    children: [{ href: "/painel/medicamentos", label: "Produtos", icon: Pill, roles: VET_ADMIN }],
  },
  {
    label: "Financeiro",
    icon: Wallet,
    roles: ["ADMIN_CLINICA", "RECEPCAO"],
    children: [
      { href: "/painel/financeiro", label: "Cobranças", icon: Receipt, exact: true, also: ["/painel/financeiro/cobrancas"] },
      { href: "/painel/financeiro/despesas", label: "Contas a pagar", icon: FileMinus, roles: ["ADMIN_CLINICA"] },
      { href: "/painel/financeiro/caixa", label: "Fluxo de caixa", icon: ChartNoAxesColumn, roles: ["ADMIN_CLINICA"] },
      { href: "/painel/financeiro/servicos", label: "Serviços e preços", icon: Tags, roles: ["ADMIN_CLINICA"] },
      { href: "/painel/financeiro/folha", label: "Folha", icon: Banknote, roles: ["ADMIN_CLINICA"] },
      { href: "/painel/financeiro/fiscal", label: "Dados fiscais", icon: Landmark, roles: ["ADMIN_CLINICA"] },
    ],
  },
  { href: "/painel/auditoria", label: "Auditoria", icon: History, roles: ["ADMIN_SISTEMA", "ADMIN_CLINICA"] },
  { href: "/painel/relatorios", label: "Relatórios", icon: ChartColumn, roles: ["ADMIN_CLINICA"] },
];

function visible(list: Item[], role: Role): Item[] {
  return list
    .filter((item) => !item.roles || item.roles.includes(role))
    .map((item) => ({ ...item, children: item.children && visible(item.children, role) }));
}

function isActive(item: Item, pathname: string) {
  if (!item.href) return false;
  if (item.href === "/painel") return pathname === "/painel";
  if (item.exact && pathname === item.href) return true;
  const prefixes = item.exact ? (item.also ?? []) : [item.href, ...(item.also ?? [])];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** O item ou algum dos seus filhos está na página atual. */
function containsActive(item: Item, pathname: string): boolean {
  return isActive(item, pathname) || (item.children ?? []).some((child) => containsActive(child, pathname));
}

/** Indicador de carregamento ao lado do item clicado, até a próxima página aparecer. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <Loader2
      aria-hidden
      className={cn("ml-auto size-3.5 shrink-0 animate-spin text-teal-600 transition-opacity", pending ? "opacity-100" : "opacity-0")}
    />
  );
}

function NavLink({
  item,
  pathname,
  depth,
  openKeys,
  toggle,
}: {
  item: Item;
  pathname: string;
  depth: number;
  openKeys: Set<string>;
  toggle: (key: string) => void;
}) {
  const Icon = item.icon;
  const active = isActive(item, pathname);
  const hasChildren = Boolean(item.children?.length);
  const open = hasChildren && openKeys.has(item.label);
  const panelId = `nav-${item.label.replace(/\W+/g, "-")}`;
  const base = cn(
    "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
    depth === 0 ? "py-2 font-medium" : "py-1.5",
  );

  const chevron = hasChildren && (
    <button
      type="button"
      onClick={() => toggle(item.label)}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={open ? `Recolher ${item.label}` : `Expandir ${item.label}`}
      className="grid size-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
    >
      <ChevronDown className={cn("size-4 transition-transform duration-200", !open && "-rotate-90")} aria-hidden />
    </button>
  );

  return (
    <li>
      <div className="flex items-center gap-0.5">
        {item.href ? (
          <Link
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              base,
              active ? "bg-teal-50 font-medium text-teal-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            <PendingHint />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => toggle(item.label)}
            aria-expanded={open}
            aria-controls={panelId}
            className={cn(base, "text-left text-slate-600 hover:bg-slate-100 hover:text-slate-900")}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
          </button>
        )}
        {chevron}
      </div>
      {hasChildren && (
        // Accordion: a altura anima de 0 até o conteúdo (grid-rows 0fr -> 1fr).
        <div
          id={panelId}
          className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
          inert={!open}
        >
          <ul className="mt-0.5 ml-4 min-h-0 space-y-0.5 overflow-hidden border-l border-slate-200 pl-1.5">
            {item.children!.map((child) => (
              <NavLink key={child.label} item={child} pathname={pathname} depth={depth + 1} openKeys={openKeys} toggle={toggle} />
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/** Todos os links em uma lista só, para o menu recolhido (só ícones). */
function flatten(list: Item[]): Item[] {
  return list.flatMap((item) => [...(item.href ? [item] : []), ...flatten(item.children ?? [])]);
}

function RailLink({ item, pathname }: { item: Item; pathname: string }) {
  const Icon = item.icon;
  const active = isActive(item, pathname);
  return (
    <li>
      <Link
        href={item.href!}
        aria-current={active ? "page" : undefined}
        aria-label={item.label}
        title={item.label}
        className={cn(
          "group/rail relative grid size-10 place-items-center rounded-lg transition-colors",
          active ? "bg-teal-50 text-teal-800" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
        <span className="pointer-events-none absolute left-full z-50 ml-2 rounded-md bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 shadow transition-opacity group-hover/rail:opacity-100 group-focus-visible/rail:opacity-100">
          {item.label}
        </span>
      </Link>
    </li>
  );
}

export function PanelNav({ role, collapsed = false }: { role: Role; collapsed?: boolean }) {
  const pathname = usePathname();
  const list = visible(items, role);

  // Abre automaticamente o grupo da página atual; o resto a pessoa abre e fecha.
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => {
    const keys = new Set<string>();
    const walk = (l: Item[]) => l.forEach((i) => { if (i.children?.length && containsActive(i, pathname)) keys.add(i.label); walk(i.children ?? []); });
    walk(list);
    return keys;
  });
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    const next = new Set(openKeys);
    const walk = (l: Item[]) => l.forEach((i) => { if (i.children?.length && containsActive(i, pathname)) next.add(i.label); walk(i.children ?? []); });
    walk(list);
    if (next.size !== openKeys.size) setOpenKeys(next);
  }

  const toggle = (key: string) =>
    setOpenKeys((keys) => {
      const next = new Set(keys);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (collapsed) {
    return (
      <nav aria-label="Menu">
        <ul className="flex flex-col items-center gap-1">
          {flatten(list).map((item) => (
            <RailLink key={item.href} item={item} pathname={pathname} />
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Menu">
      <ul className="flex flex-col gap-1">
        {list.map((item) => (
          <NavLink key={item.label} item={item} pathname={pathname} depth={0} openKeys={openKeys} toggle={toggle} />
        ))}
      </ul>
    </nav>
  );
}
