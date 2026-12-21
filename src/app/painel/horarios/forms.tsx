"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { saveBookingSettings, saveClinicContact, saveSpecialDay, saveWeekHours } from "./actions";

type WeekHours = { weekday: number; open: boolean; opensAt: string; closesAt: string };

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
// Segunda primeiro, domingo por último, como a maioria das clínicas pensa a semana.
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function TimeSelect(props: { name: string; defaultValue: string; disabled?: boolean; label: string }) {
  return (
    <Select name={props.name} defaultValue={props.defaultValue} aria-label={props.label} disabled={props.disabled} searchable={false} className="w-28">
      {TIME_OPTIONS.map((t) => (
        <option key={t} value={t}>{t}</option>
      ))}
    </Select>
  );
}

export function WeekHoursForm({ hours }: { hours: WeekHours[] }) {
  const [state, action, pending] = useActionState(saveWeekHours, null);
  const [open, setOpen] = useState(() => Object.fromEntries(hours.map((h) => [h.weekday, h.open])));

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <ul className="divide-y divide-slate-100">
        {ORDER.map((weekday) => {
          const h = hours[weekday];
          const isOpen = open[weekday];
          return (
            <li key={weekday} className="flex flex-wrap items-center gap-4 py-3">
              <label className="flex w-40 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  name={`open-${weekday}`}
                  checked={isOpen}
                  onChange={(event) => setOpen({ ...open, [weekday]: event.target.checked })}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    "relative h-6 w-11 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2",
                    isOpen ? "bg-teal-600" : "bg-slate-300",
                  )}
                >
                  <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", isOpen ? "left-5.5" : "left-0.5")} />
                </span>
                <span className="text-sm font-medium text-slate-900">{WEEKDAYS[weekday]}</span>
              </label>
              <div className={cn("flex items-center gap-2 transition-opacity", !isOpen && "opacity-40")}>
                <TimeSelect name={`opens-${weekday}`} defaultValue={h.opensAt} label={`${WEEKDAYS[weekday]}: abre`} />
                <span className="text-sm text-slate-500">às</span>
                <TimeSelect name={`closes-${weekday}`} defaultValue={h.closesAt} label={`${WEEKDAYS[weekday]}: fecha`} />
              </div>
              {!isOpen && <span className="text-sm text-slate-500">Fechado</span>}
            </li>
          );
        })}
      </ul>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar horário"}</Button>
    </form>
  );
}

export function SpecialDayForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(saveSpecialDay, null);
  const v: Record<string, string | undefined> = state?.fields ?? {};
  const [open, setOpen] = useState(v.open ?? "nao");

  return (
    <form action={action} className="space-y-4" key={state?.success}>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data" htmlFor="special-date">
          <DatePicker id="special-date" name="date" defaultValue={v.date} min={today} required />
        </Field>
        <Field label="Nesse dia a clínica" htmlFor="special-open">
          <Select id="special-open" name="open" value={open} onChange={(event) => setOpen(event.target.value)}>
            <option value="nao">Fica fechada</option>
            <option value="sim">Abre em horário diferente</option>
          </Select>
        </Field>
        {open === "sim" && (
          <div className="flex items-end gap-2 sm:col-span-2">
            <Field label="Abre" htmlFor="special-opens">
              <TimeSelect name="opensAt" defaultValue={v.opensAt || "08:00"} label="Abre" />
            </Field>
            <Field label="Fecha" htmlFor="special-closes">
              <TimeSelect name="closesAt" defaultValue={v.closesAt || "12:00"} label="Fecha" />
            </Field>
          </div>
        )}
        <Field label="Motivo" htmlFor="special-note" className="sm:col-span-2">
          <Input id="special-note" name="note" defaultValue={v.note} placeholder="Ex.: Feriado de Natal, plantão, dedetização" required />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar dia especial"}</Button>
    </form>
  );
}

export function ContactForm({ initial }: { initial: { phone: string; email: string; address: string } }) {
  const [state, action, pending] = useActionState(saveClinicContact, null);
  const v = { ...initial, ...state?.fields };
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Telefone" htmlFor="clinic-phone">
          <Input id="clinic-phone" name="phone" type="tel" defaultValue={v.phone} />
        </Field>
        <Field label="E-mail" htmlFor="clinic-email">
          <Input id="clinic-email" name="email" type="email" defaultValue={v.email} />
        </Field>
        <Field label="Endereço" htmlFor="clinic-address" className="sm:col-span-2">
          <Input id="clinic-address" name="address" defaultValue={v.address} placeholder="Rua, número, bairro, cidade" />
        </Field>
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Salvar contato"}</Button>
    </form>
  );
}

export function BookingSettingsForm({ initial }: { initial: { onlineBooking: boolean; bookingLeadHours: number } }) {
  const [state, action, pending] = useActionState(saveBookingSettings, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="onlineBooking" defaultChecked={initial.onlineBooking} className="size-4 rounded border-slate-300 text-teal-600" />
        Tutores podem marcar e desmarcar consultas pelo portal
      </label>
      <Field label="Antecedência mínima (horas)" htmlFor="bookingLeadHours" className="max-w-xs">
        <Input
          id="bookingLeadHours"
          name="bookingLeadHours"
          type="number"
          min={0}
          max={168}
          defaultValue={state?.fields?.bookingLeadHours ?? initial.bookingLeadHours}
          required
        />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
    </form>
  );
}
