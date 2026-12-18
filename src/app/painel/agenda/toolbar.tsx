"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { DatePicker, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

import { agendaHref, type AgendaView } from "./href";

const VIEWS: { id: AgendaView; label: string }[] = [
  { id: "mes", label: "Mês" },
  { id: "semana", label: "Semana" },
  { id: "dia", label: "Dia" },
];

export function AgendaToolbar({
  view,
  day,
  today,
  prev,
  next,
  title,
  vet,
  vets,
}: {
  view: AgendaView;
  day: string;
  today: string;
  prev: string;
  next: string;
  title: string;
  vet?: string;
  vets: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (href: string) => startTransition(() => router.push(href));

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <Link href={agendaHref(view, prev, vet)} className={buttonClasses("secondary", "md", "px-2.5")} aria-label="Anterior">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <Link href={agendaHref(view, today, vet)} className={buttonClasses("secondary")}>Hoje</Link>
        <Link href={agendaHref(view, next, vet)} className={buttonClasses("secondary", "md", "px-2.5")} aria-label="Próximo">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        {title}
        <Loader2 className={cn("size-4 animate-spin text-teal-600 transition-opacity", pending ? "opacity-100" : "opacity-0")} aria-hidden />
      </h2>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Visão da agenda" className="inline-flex rounded-lg bg-slate-100 p-1">
          {VIEWS.map((v) => (
            <Link
              key={v.id}
              role="tab"
              aria-selected={view === v.id}
              href={agendaHref(v.id, day, vet)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition",
                view === v.id ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900",
              )}
            >
              {v.label}
            </Link>
          ))}
        </div>
        <DatePicker
          value={day}
          onChange={(value) => value && go(agendaHref(view, value, vet))}
          aria-label="Ir para data"
          clearable={false}
          className="w-40"
        />
        <Select
          value={vet ?? ""}
          onChange={(event) => go(agendaHref(view, day, event.target.value || undefined))}
          aria-label="Veterinário"
          className="w-52"
          searchable={false}
        >
          <option value="">Todos os veterinários</option>
          {vets.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </Select>
      </div>
    </div>
  );
}
