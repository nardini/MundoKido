"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  Clock,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  PackageSearch,
  PawPrint,
  Pill,
  Stethoscope,
  UserCog,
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
    children: [{ href: "/painel/horarios", label: "Horários", icon: Clock, roles: ["ADMIN_CLINICA"] }],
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
];

function visible(list: Item[], role: Role): Item[] {
  return list
    .filter((item) => !item.roles || item.roles.includes(role))
    .map((item) => ({ ...item, children: item.children && visible(item.children, role) }));
}

function isActive(item: Item, pathname: string) {
  if (!item.href) return false;
  if (item.href === "/painel") return pathname === "/painel";
  return [item.href, ...(item.also ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Indicador de carregamento ao lado do item clicado, até a próxima página aparecer. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <Loader2
      aria-hidden
      className={cn("ml-auto size-3.5 animate-spin text-teal-600 transition-opacity", pending ? "opacity-100" : "opacity-0")}
    />
  );
}

function NavLink({ item, pathname, depth }: { item: Item; pathname: string; depth: number }) {
  const Icon = item.icon;
  const active = isActive(item, pathname);
  const base = cn(
    "flex items-center gap-3 rounded-lg px-3 text-sm transition-colors",
    depth === 0 ? "py-2 font-medium" : "py-1.5",
  );

  return (
    <li>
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
        <p className={cn(base, "font-medium text-slate-500")}>
          <Icon className="size-4 shrink-0" aria-hidden />
          {item.label}
        </p>
      )}
      {item.children && item.children.length > 0 && (
        <ul className="mt-0.5 ml-5 space-y-0.5 border-l border-slate-200 pl-2">
          {item.children.map((child) => (
            <NavLink key={child.label} item={child} pathname={pathname} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function PanelNav({ role }: { role: Role }) {
  const pathname = usePathname();

  return (
    <nav>
      <ul className="flex flex-col gap-1">
        {visible(items, role).map((item) => (
          <NavLink key={item.label} item={item} pathname={pathname} depth={0} />
        ))}
      </ul>
    </nav>
  );
}
