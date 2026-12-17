"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, CalendarDays, LayoutDashboard, PackageSearch, PawPrint, Pill, Stethoscope, UserCog } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLINIC_ROLES, type Role } from "@/lib/roles";

const CLINIC: Role[] = [...CLINIC_ROLES];

type Item = { href: string; label: string; icon: typeof LayoutDashboard; roles?: Role[]; soon?: boolean };

const items: Item[] = [
  { href: "/painel", label: "Visão geral", icon: LayoutDashboard },
  { href: "/painel/clinicas", label: "Clínicas", icon: Building2, roles: ["ADMIN_SISTEMA"] },
  { href: "/painel/agenda", label: "Agenda", icon: CalendarDays, roles: CLINIC },
  { href: "/painel/tutores", label: "Tutores e pets", icon: PawPrint, roles: CLINIC },
  { href: "/painel/prontuario", label: "Prontuário", icon: Stethoscope, roles: ["ADMIN_CLINICA", "VETERINARIO"] },
  { href: "/painel/medicamentos", label: "Medicamentos", icon: Pill, roles: ["ADMIN_CLINICA", "VETERINARIO"] },
  { href: "/painel/estoque", label: "Estoque", icon: PackageSearch, roles: CLINIC, soon: true },
  { href: "/painel/usuarios", label: "Equipe", icon: UserCog, roles: ["ADMIN_CLINICA"] },
];

export function PanelNav({ role }: { role: Role }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {items
        .filter((item) => !item.roles || item.roles.includes(role))
        .map(({ href, label, icon: Icon, soon }) => {
          const active =
            href === "/painel" ? pathname === href : pathname.startsWith(href) || (href === "/painel/tutores" && pathname.startsWith("/painel/pets"));
          if (soon) {
            return (
              <span key={href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400" title="Em breve">
                <Icon className="size-4" aria-hidden />
                {label}
                <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase">em breve</span>
              </span>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                active ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          );
        })}
    </nav>
  );
}

