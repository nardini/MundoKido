"use client";

import { useState } from "react";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/roles";
import { ThemeToggle } from "@/components/theme";
import { PanelNav } from "./nav";

import { SIDEBAR_COOKIE } from "./sidebar-cookie";

/** Menu lateral. Pode ser recolhido para uma barra só com ícones; a escolha fica salva num cookie. */
export function Sidebar({
  initialCollapsed,
  role,
  clinicName,
  userName,
  roleLabel,
  signOut,
}: {
  initialCollapsed: boolean;
  role: Role;
  clinicName: string;
  userName: string;
  roleLabel: string;
  signOut: () => Promise<void>;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "recolhido" : "aberto"}; path=/; max-age=31536000; samesite=lax`;
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const initials = userName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <aside
      className={cn(
        "flex flex-col gap-6 print:hidden border-b border-slate-200 bg-white p-4 transition-[width] duration-200 md:sticky md:top-0 md:h-dvh md:border-r md:border-b-0",
        collapsed ? "md:w-[4.5rem] md:px-3" : "md:w-64",
      )}
    >
      <div className={cn("flex items-start justify-between gap-2", collapsed && "md:flex-col md:items-center")}>
        <div className={cn("min-w-0", collapsed && "md:hidden")}>
          <Logo href="/painel" />
          <p className="mt-2 truncate text-xs text-slate-500">{clinicName}</p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Mostrar menu" : "Ocultar menu"}
          title={collapsed ? "Mostrar menu" : "Ocultar menu"}
          className="hidden size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:grid"
        >
          <ToggleIcon className="size-5" aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto md:-mx-1 md:px-1">
        {/* No celular o menu continua sempre aberto no topo. */}
        <div className={cn(collapsed && "md:hidden")}>
          <PanelNav role={role} />
        </div>
        {collapsed && (
          <div className="hidden md:block">
            <PanelNav role={role} collapsed />
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 pt-4">
        {collapsed ? (
          <div className="hidden flex-col items-center gap-2 md:flex">
            <ThemeToggle />
            <span title={`${userName} · ${roleLabel}`} className="grid size-9 place-items-center rounded-full bg-teal-50 text-xs font-semibold text-teal-800">
              {initials}
            </span>
            <form action={signOut}>
              <button type="submit" aria-label="Sair" title="Sair" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                <LogOut className="size-4" aria-hidden />
              </button>
            </form>
          </div>
        ) : null}
        <div className={cn(collapsed && "md:hidden")}>
          <p className="truncate text-sm font-medium text-slate-900">{userName}</p>
          <p className="text-xs text-slate-500">{roleLabel}</p>
          <ThemeToggle withLabel className="mt-3 w-full" />
          <form action={signOut} className="mt-1">
            <button type="submit" className="flex h-8 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
              <LogOut className="size-4" aria-hidden /> Sair
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
