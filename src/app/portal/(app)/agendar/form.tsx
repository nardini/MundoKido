"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import { bookOnline } from "../actions";

const REASONS = ["Consulta de rotina", "Vacinação", "Retorno", "Check-up", "Problema de pele", "Vômito ou diarreia"];

export function BookingForm({
  pets,
  petId,
  vetId,
  day,
  slots,
}: {
  pets: { id: string; name: string }[];
  petId: string;
  vetId: string;
  day: string;
  slots: string[];
}) {
  const [state, action, pending] = useActionState(bookOnline, null as FormState);
  const v = { petId, reason: "", notes: "", time: "", ...state?.fields };

  if (!slots.length) {
    return <p className="text-sm text-slate-600">Não há horários livres neste dia. Escolha outro dia acima.</p>;
  }

  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="vetId" value={vetId} />

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Horário</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {slots.map((time) => (
            <label key={time} className="cursor-pointer">
              <input type="radio" name="time" value={time} defaultChecked={v.time === time} required className="peer sr-only" />
              <span
                className={cn(
                  "block rounded-lg py-2 text-center text-sm font-medium tabular-nums ring-1 ring-slate-300 transition",
                  "hover:ring-teal-400 peer-checked:bg-teal-600 peer-checked:text-white peer-checked:ring-teal-600 peer-focus-visible:outline-2 peer-focus-visible:outline-teal-600",
                )}
              >
                {time}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pet" htmlFor="petId">
          <Select id="petId" name="petId" defaultValue={v.petId} required>
            {pets.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo da consulta" htmlFor="reason">
          <Input id="reason" name="reason" list="motivos" defaultValue={v.reason} maxLength={200} placeholder="Ex.: Vacinação" required />
          <datalist id="motivos">
            {REASONS.map((r) => <option key={r} value={r} />)}
          </datalist>
        </Field>
        <Field label="Observações (opcional)" htmlFor="notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={v.notes} maxLength={500} placeholder="Algo que a equipe deva saber antes da consulta" />
        </Field>
      </div>

      <Button type="submit" disabled={pending}>{pending ? "Marcando..." : "Confirmar agendamento"}</Button>
    </form>
  );
}
