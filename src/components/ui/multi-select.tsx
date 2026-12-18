"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePopover } from "./use-popover";

export type MultiOption = { value: string; label: string; hint?: string | null };

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Escolha de vários itens, com busca. Envia um campo `name` para cada item escolhido. */
export function MultiSelect({
  id,
  name,
  options,
  defaultValue = [],
  placeholder = "Selecione...",
  emptyText = "Nada encontrado.",
}: {
  id?: string;
  name: string;
  options: MultiOption[];
  defaultValue?: string[];
  placeholder?: string;
  emptyText?: string;
}) {
  const [selected, setSelected] = useState<string[]>(defaultValue);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { open, setOpen, rootRef, triggerRef, placement } = usePopover<HTMLDivElement>();
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return q ? options.filter((o) => normalize(`${o.label} ${o.hint ?? ""}`).includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  function toggle(value: string) {
    setSelected((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));
  }

  function onKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((a) => Math.min(visible.length - 1, a + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visible[active]) toggle(visible[active].value);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const chosen = options.filter((o) => selected.includes(o.value));

  return (
    <div ref={rootRef} className="relative">
      {selected.map((value) => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}
      <div
        ref={triggerRef}
        id={id}
        role="combobox"
        tabIndex={0}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex min-h-10 w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 text-sm shadow-xs ring-1 ring-inset ring-slate-300 transition hover:ring-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600",
          open && "ring-2 ring-teal-600",
        )}
      >
        {chosen.length === 0 && <span className="px-1 text-slate-400">{placeholder}</span>}
        {chosen.map((o) => (
          <span key={o.value} className="inline-flex items-center gap-1 rounded-md bg-teal-50 py-0.5 pr-1 pl-2 text-xs font-medium text-teal-800 ring-1 ring-teal-200">
            {o.label}
            <button
              type="button"
              aria-label={`Remover ${o.label}`}
              onClick={(event) => {
                event.stopPropagation();
                toggle(o.value);
              }}
              className="rounded p-0.5 hover:bg-teal-100"
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <ChevronDown className={cn("ml-auto size-4 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden />
      </div>

      {open && (
        <div
          className={cn(
            "animate-pop absolute z-50 w-full overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200",
            placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          <div className="flex items-center gap-2 border-b border-slate-100 px-3">
            <Search className="size-4 text-slate-400" aria-hidden />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
              placeholder="Buscar..."
              aria-label="Buscar"
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
          <ul id={listId} role="listbox" aria-multiselectable className="max-h-64 overflow-y-auto p-1">
            {visible.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{emptyText}</li>}
            {visible.map((o, index) => {
              const isOn = selected.includes(o.value);
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={isOn}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => toggle(o.value)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", index === active && "bg-slate-100")}
                >
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded ring-1 ring-inset",
                      isOn ? "bg-teal-600 text-white ring-teal-600" : "bg-white ring-slate-300",
                    )}
                  >
                    {isOn && <Check className="size-3" aria-hidden />}
                  </span>
                  <span className="flex-1">
                    <span className="block text-slate-900">{o.label}</span>
                    {o.hint && <span className="block text-xs text-slate-500">{o.hint}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
