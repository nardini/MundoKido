"use client";

import { useActionState, useState } from "react";
import { CalendarOff, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { saveAppointment } from "./actions";

type Option = { id: string; label: string };

/** Horário de funcionamento: semana padrão (0 = domingo) e dias especiais por data. */
export type ClinicHours = {
  week: { open: boolean; opensAt: string; closesAt: string }[];
  specials: Record<string, { open: boolean; opensAt: string | null; closesAt: string | null; note: string }>;
};

function hoursOn(day: string, hours: ClinicHours) {
  const special = hours.specials[day];
  if (special) return { ...special };
  const regular = hours.week[new Date(`${day}T12:00:00Z`).getUTCDay()];
  return { ...regular, note: null as string | null };
}

function slots(from: string, to: string, step = 15) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const list: string[] = [];
  for (let m = toMin(from); m < toMin(to); m += step) {
    list.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return list;
}

/** Data (calendário) + horário (lista com os horários em que a clínica atende). */
function DateTimeField({
  defaultValue,
  hours,
  today,
  compact = false,
}: {
  defaultValue?: string;
  hours: ClinicHours;
  today: string;
  compact?: boolean;
}) {
  const [date, setDate] = useState(defaultValue?.slice(0, 10) ?? "");
  const [time, setTime] = useState(defaultValue?.slice(11, 16) ?? "");
  const day = date ? hoursOn(date, hours) : null;
  const options = day?.open && day.opensAt && day.closesAt ? slots(day.opensAt, day.closesAt) : slots("06:00", "22:00");
  if (time && !options.includes(time)) options.unshift(time);

  return (
    <div className={compact ? "space-y-2" : "space-y-2 sm:col-span-2"}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Data" htmlFor="date">
          <DatePicker
            id="date"
            value={date}
            onChange={setDate}
            required
            clearable={false}
            dayClassName={(d) => (hoursOn(d, hours).open ? undefined : "text-slate-300 line-through")}
          />
        </Field>
        <Field label="Horário" htmlFor="time">
          <Select id="time" value={time} onChange={(event) => setTime(event.target.value)} required searchable placeholder="Escolha o horário">
            <option value="" disabled>Escolha o horário</option>
            {options.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Select>
        </Field>
      </div>
      <input type="hidden" name="startsAt" value={date && time ? `${date}T${time}` : ""} />
      {day && (
        <p className={`flex items-center gap-2 text-sm ${day.open ? "text-slate-500" : "text-amber-700"}`}>
          {day.open ? <Clock className="size-4" aria-hidden /> : <CalendarOff className="size-4" aria-hidden />}
          {day.open ? `Atendimento das ${day.opensAt} às ${day.closesAt}` : "A clínica está fechada neste dia"}
          {day.note && ` · ${day.note}`}
          {date < today && " · Data no passado"}
        </p>
      )}
    </div>
  );
}

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export function AppointmentForm({
  appointmentId = null,
  pets,
  vets,
  initial = {},
  hours,
  today,
  compact = false,
}: {
  appointmentId?: string | null;
  pets: Option[];
  vets: Option[];
  initial?: Record<string, string | undefined>;
  hours: ClinicHours;
  today: string;
  /** Uma coluna só (para o painel lateral da agenda). */
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState(saveAppointment.bind(null, appointmentId), null as FormState);
  const wide = compact ? "" : "sm:col-span-2";
  const v: Record<string, string | undefined> = { durationMin: "30", ...initial, ...state?.fields };

  if (vets.length === 0) {
    return <p className="text-sm text-slate-600">Cadastre pelo menos um usuário com o perfil Veterinário em Equipe para usar a agenda.</p>;
  }

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className={compact ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
        <Field label="Pet" htmlFor="petId">
          <Select id="petId" name="petId" defaultValue={v.petId ?? ""} required>
            <option value="" disabled>Escolha o pet...</option>
            {pets.map((pet) => (
              <option key={pet.id} value={pet.id}>{pet.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Veterinário" htmlFor="vetId">
          <Select id="vetId" name="vetId" defaultValue={v.vetId ?? vets[0].id} required>
            {vets.map((vet) => (
              <option key={vet.id} value={vet.id}>{vet.label}</option>
            ))}
          </Select>
        </Field>
        <DateTimeField key={state?.fields?.startsAt} defaultValue={v.startsAt} hours={hours} today={today} compact={compact} />
        <Field label="Duração" htmlFor="durationMin">
          <Select id="durationMin" name="durationMin" defaultValue={v.durationMin}>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{d} minutos</option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo" htmlFor="reason" className={wide}>
          <Input id="reason" name="reason" defaultValue={v.reason} placeholder="Ex.: vacina, retorno, vômito há 2 dias" required />
        </Field>
        <Field label="Observações" htmlFor="notes" className={wide}>
          <Textarea id="notes" name="notes" defaultValue={v.notes} />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : appointmentId ? "Salvar alterações" : "Marcar consulta"}
      </Button>
    </form>
  );
}
