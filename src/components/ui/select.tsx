"use client";

import { Children, isValidElement, useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePopover } from "./use-popover";

type Option = { value: string; label: string; disabled: boolean };

type OptionProps = { value?: string | number; children?: React.ReactNode; disabled?: boolean };

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Lê as <option> filhas para manter a mesma forma de uso do <select> nativo. */
function readOptions(children: React.ReactNode): Option[] {
  const options: Option[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    if (child.type === "option") {
      const label = textOf(child.props.children);
      const value = child.props.value !== undefined ? String(child.props.value) : label;
      options.push({ value, label, disabled: Boolean(child.props.disabled) });
    } else if (child.type === "optgroup" || (child.props as { children?: React.ReactNode }).children) {
      options.push(...readOptions((child.props as { children?: React.ReactNode }).children));
    }
  });
  return options;
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

type SelectProps = Omit<React.ComponentProps<"select">, "value" | "defaultValue"> & {
  value?: string | number;
  defaultValue?: string | number;
  /** Mostra uma busca dentro da lista. Por padrão aparece quando há mais de 8 opções. */
  searchable?: boolean;
  placeholder?: string;
};

/**
 * Lista de seleção com visual próprio. Por baixo mantém um <select> nativo escondido,
 * então funciona em formulários, com `required`, `name` e `onChange` como antes.
 */
export function Select({
  children,
  className,
  value,
  defaultValue,
  onChange,
  name,
  id,
  required,
  disabled,
  searchable,
  placeholder = "Selecione...",
  form,
  ...rest
}: SelectProps) {
  const options = useMemo(() => readOptions(children), [children]);
  const controlled = value !== undefined;
  const initial = String(defaultValue ?? options.find((o) => !o.disabled)?.value ?? "");
  const [inner, setInner] = useState(initial);
  const current = controlled ? String(value) : inner;
  const selected = options.find((o) => o.value === current);

  const nativeRef = useRef<HTMLSelectElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const { open, setOpen, rootRef, triggerRef, placement } = usePopover<HTMLButtonElement>();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const withSearch = searchable ?? options.length > 8;

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return q ? options.filter((o) => normalize(o.label).includes(q)) : options;
  }, [options, query]);

  // Quando o formulário é limpo (inclusive pelo React depois de uma ação), o <select> nativo
  // volta para a primeira opção. Reaplica o valor certo logo depois.
  const wanted = useRef({ current, initial });
  useLayoutEffect(() => {
    wanted.current = { current, initial };
  });
  useEffect(() => {
    const native = nativeRef.current;
    const formEl = native?.form;
    if (!formEl) return;
    const onReset = () => {
      // Espera o React terminar a renderização que acompanha a limpeza.
      setTimeout(() => {
        const value = controlled ? wanted.current.current : wanted.current.initial;
        if (!controlled) setInner(value);
        if (native) native.value = value;
      });
    };
    formEl.addEventListener("reset", onReset);
    return () => formEl.removeEventListener("reset", onReset);
  }, [controlled]);

  function openList() {
    if (disabled) return;
    setQuery("");
    const index = Math.max(0, options.findIndex((o) => o.value === current));
    setActive(index);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    if (withSearch) searchRef.current?.focus();
    else listRef.current?.focus();
  }, [open, withSearch]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function choose(option: Option) {
    if (option.disabled) return;
    const native = nativeRef.current;
    if (native) native.value = option.value;
    if (!controlled) setInner(option.value);
    setOpen(false);
    triggerRef.current?.focus();
    if (onChange && native) {
      onChange({ target: native, currentTarget: native } as React.ChangeEvent<HTMLSelectElement>);
    }
  }

  function move(step: number) {
    if (visible.length === 0) return;
    let next = active;
    for (let i = 0; i < visible.length; i++) {
      next = (next + step + visible.length) % visible.length;
      if (!visible[next].disabled) break;
    }
    setActive(next);
  }

  function onListKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visible[active]) choose(visible[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (!withSearch && event.key.length === 1) {
      const index = visible.findIndex((o) => normalize(o.label).startsWith(normalize(event.key)));
      if (index >= 0) setActive(index);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative w-full", className?.match(/\bw-\S+/g)?.join(" "))}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={rest["aria-label"]}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            openList();
          }
        }}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-lg bg-white px-3 text-left text-sm shadow-xs ring-1 ring-inset ring-slate-300 transition",
          "hover:ring-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-60",
          open && "ring-2 ring-teal-600",
          className?.replace(/\bw-\S+/g, ""),
        )}
      >
        <span className={cn("flex-1 truncate", (!selected || selected.disabled) && "text-slate-400")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {/* <select> nativo escondido: envia o valor no formulário e valida o "required". */}
      <select
        ref={nativeRef}
        name={name}
        form={form}
        required={required}
        disabled={disabled}
        value={current}
        onChange={() => {}}
        tabIndex={-1}
        aria-hidden
        onFocus={() => triggerRef.current?.focus()}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled && o.value !== ""}>
            {o.label}
          </option>
        ))}
      </select>

      {open && (
        <div
          className={cn(
            "animate-pop absolute z-50 w-full min-w-48 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200",
            placement === "top" ? "bottom-full mb-1.5 origin-bottom" : "top-full mt-1.5 origin-top",
          )}
        >
          {withSearch && (
            <div className="flex items-center gap-2 border-b border-slate-100 px-3">
              <Search className="size-4 text-slate-400" aria-hidden />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={onListKey}
                placeholder="Buscar..."
                aria-label="Buscar opção"
                className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            onKeyDown={onListKey}
            className="max-h-64 overflow-y-auto p-1 outline-none"
          >
            {visible.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nada encontrado.</li>}
            {visible.map((option, index) => {
              const isSelected = option.value === current;
              if (option.disabled && option.value === "") return null;
              return (
                <li
                  key={option.value}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700",
                    index === active && "bg-slate-100 text-slate-900",
                    isSelected && "font-medium text-teal-800",
                    option.disabled && "cursor-not-allowed opacity-50",
                  )}
                >
                  <span className="flex-1 truncate">{option.label}</span>
                  {isSelected && <Check className="size-4 text-teal-600" aria-hidden />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
