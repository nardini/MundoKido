"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePopover } from "./use-popover";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function parse(value: string | undefined) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) } : null;
}

function todayIso() {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatIsoDate(value: string) {
  const p = parse(value);
  return p ? `${pad(p.d)}/${pad(p.m + 1)}/${p.y}` : "";
}

type View = "days" | "months" | "years";

type DatePickerProps = {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  className?: string;
  clearable?: boolean;
  "aria-label"?: string;
  /** Pinta dias específicos (ex.: dias em que a clínica fecha). */
  dayClassName?: (value: string) => string | undefined;
};

/** Campo de data com calendário próprio. Envia "AAAA-MM-DD" no formulário. */
export function DatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  required,
  disabled,
  min,
  max,
  placeholder = "dd/mm/aaaa",
  className,
  clearable = !required,
  dayClassName,
  ...rest
}: DatePickerProps) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const current = controlled ? value : inner;
  const { open, setOpen, rootRef, triggerRef, placement } = usePopover<HTMLButtonElement>(380);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const today = todayIso();
  const base = parse(current) ?? parse(today)!;
  const [cursor, setCursor] = useState({ y: base.y, m: base.m });
  const [focus, setFocus] = useState(current || today);
  const [view, setView] = useState<View>("days");

  useEffect(() => {
    const formEl = hiddenRef.current?.form;
    if (!formEl || controlled) return;
    const onReset = () => setInner(defaultValue);
    formEl.addEventListener("reset", onReset);
    return () => formEl.removeEventListener("reset", onReset);
  }, [controlled, defaultValue]);

  useEffect(() => {
    if (open && view === "days") gridRef.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, view, focus]);

  function show() {
    const start = parse(current) ?? parse(today)!;
    setCursor({ y: start.y, m: start.m });
    setFocus(current || today);
    setView("days");
    setOpen(true);
  }

  function set(next: string) {
    if (!controlled) setInner(next);
    onChange?.(next);
  }

  function pick(day: string) {
    if ((min && day < min) || (max && day > max)) return;
    set(day);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function shiftMonth(step: number) {
    const date = new Date(cursor.y, cursor.m + step, 1);
    setCursor({ y: date.getFullYear(), m: date.getMonth() });
  }

  function moveFocus(days: number) {
    const p = parse(focus)!;
    const date = new Date(p.y, p.m, p.d + days);
    setFocus(iso(date.getFullYear(), date.getMonth(), date.getDate()));
    setCursor({ y: date.getFullYear(), m: date.getMonth() });
  }

  function onGridKey(event: React.KeyboardEvent) {
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in keys) {
      event.preventDefault();
      moveFocus(keys[event.key]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(focus);
    } else if (event.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  const first = new Date(cursor.y, cursor.m, 1);
  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(cursor.y, cursor.m, 1 - first.getDay() + i);
    return { value: iso(date.getFullYear(), date.getMonth(), date.getDate()), day: date.getDate(), inMonth: date.getMonth() === cursor.m };
  });
  const rows = cells[35].inMonth ? cells : cells.slice(0, 35);
  const yearStart = cursor.y - (cursor.y % 12);

  return (
    <div ref={rootRef} className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={rest["aria-label"]}
        onClick={() => (open ? setOpen(false) : show())}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-lg bg-white px-3 text-left text-sm shadow-xs ring-1 ring-inset ring-slate-300 transition",
          "hover:ring-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60",
          open && "ring-2 ring-teal-600",
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-teal-600" aria-hidden />
        <span className={cn("flex-1 tabular-nums", !current && "text-slate-400")}>{current ? formatIsoDate(current) : placeholder}</span>
        {clearable && current && !disabled && (
          <span
            role="button"
            tabIndex={-1}
            aria-label="Limpar data"
            onClick={(event) => {
              event.stopPropagation();
              set("");
            }}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-3.5" aria-hidden />
          </span>
        )}
      </button>
      <input
        ref={hiddenRef}
        name={name}
        value={current}
        required={required}
        onChange={() => {}}
        tabIndex={-1}
        aria-hidden
        onFocus={() => triggerRef.current?.focus()}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      />

      {open && (
        <div
          role="dialog"
          aria-label="Escolher data"
          className={cn(
            "animate-pop absolute z-50 w-72 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-200",
            placement === "top" ? "bottom-full mb-1.5 origin-bottom-left" : "top-full mt-1.5 origin-top-left",
          )}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => (view === "days" ? shiftMonth(-1) : setCursor({ ...cursor, y: cursor.y - (view === "years" ? 12 : 1) }))}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Anterior"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")}
              className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              {view === "days" && `${MONTHS[cursor.m]} ${cursor.y}`}
              {view === "months" && cursor.y}
              {view === "years" && `${yearStart} – ${yearStart + 11}`}
            </button>
            <button
              type="button"
              onClick={() => (view === "days" ? shiftMonth(1) : setCursor({ ...cursor, y: cursor.y + (view === "years" ? 12 : 1) }))}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Próximo"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>

          {view === "days" && (
            <div ref={gridRef} onKeyDown={onGridKey}>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-slate-400">
                {WEEKDAYS.map((w, i) => (
                  <span key={i} className="py-1">{w}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {rows.map((cell) => {
                  const isSelected = cell.value === current;
                  const isToday = cell.value === today;
                  const blocked = (min && cell.value < min) || (max && cell.value > max);
                  return (
                    <button
                      key={cell.value}
                      type="button"
                      data-day={cell.value}
                      tabIndex={cell.value === focus ? 0 : -1}
                      disabled={Boolean(blocked)}
                      onClick={() => pick(cell.value)}
                      className={cn(
                        "relative grid size-9 place-items-center rounded-full text-sm tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500",
                        cell.inMonth ? "text-slate-800" : "text-slate-300",
                        !isSelected && "hover:bg-teal-50 hover:text-teal-800",
                        dayClassName?.(cell.value),
                        isToday && !isSelected && "font-semibold text-teal-700 ring-1 ring-inset ring-teal-300",
                        isSelected && "bg-teal-600 font-semibold text-white shadow-sm",
                        blocked && "cursor-not-allowed opacity-30",
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {view === "months" && (
            <div className="grid grid-cols-3 gap-1">
              {MONTHS.map((label, m) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setCursor({ y: cursor.y, m });
                    setView("days");
                  }}
                  className={cn(
                    "rounded-lg py-2.5 text-sm hover:bg-teal-50 hover:text-teal-800",
                    m === cursor.m ? "bg-teal-600 font-semibold text-white hover:bg-teal-600 hover:text-white" : "text-slate-700",
                  )}
                >
                  {label.slice(0, 3)}
                </button>
              ))}
            </div>
          )}

          {view === "years" && (
            <div className="grid grid-cols-3 gap-1">
              {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setCursor({ y, m: cursor.m });
                    setView("months");
                  }}
                  className={cn(
                    "rounded-lg py-2.5 text-sm tabular-nums hover:bg-teal-50 hover:text-teal-800",
                    y === cursor.y ? "bg-teal-600 font-semibold text-white hover:bg-teal-600 hover:text-white" : "text-slate-700",
                  )}
                >
                  {y}
                </button>
              ))}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
            {clearable ? (
              <button type="button" onClick={() => { set(""); setOpen(false); }} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
                Limpar
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => pick(today)} className="rounded-lg px-2 py-1 text-sm font-medium text-teal-700 hover:bg-teal-50">
              Hoje
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
