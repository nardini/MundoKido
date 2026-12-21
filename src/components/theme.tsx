"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDark = () => document.documentElement.classList.contains("dark");

/** Botão que alterna entre o modo claro e o escuro e guarda a escolha. */
export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? "Usar modo claro" : "Usar modo escuro";
  const Icon = dark ? Sun : Moon;

  function toggle() {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "escuro" : "claro");
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        withLabel ? "h-8 px-3" : "size-9 justify-center",
        className,
      )}
    >
      <Icon className="size-4" aria-hidden />
      {withLabel && (dark ? "Modo claro" : "Modo escuro")}
    </button>
  );
}
