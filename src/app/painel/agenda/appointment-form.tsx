"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { saveAppointment } from "./actions";

type Option = { id: string; label: string };

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export function AppointmentForm({
  appointmentId = null,
  pets,
  vets,
  initial = {},
}: {
  appointmentId?: string | null;
  pets: Option[];
  vets: Option[];
  initial?: Record<string, string | undefined>;
}) {
  const [state, action, pending] = useActionState(saveAppointment.bind(null, appointmentId), null as FormState);
  const v: Record<string, string | undefined> = { durationMin: "30", ...initial, ...state?.fields };

  if (vets.length === 0) {
    return <p className="text-sm text-slate-600">Cadastre pelo menos um usuário com o perfil Veterinário em Equipe para usar a agenda.</p>;
  }

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field label="Data e horário" htmlFor="startsAt">
          <Input id="startsAt" name="startsAt" type="datetime-local" step={300} defaultValue={v.startsAt} required />
        </Field>
        <Field label="Duração" htmlFor="durationMin">
          <Select id="durationMin" name="durationMin" defaultValue={v.durationMin}>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{d} minutos</option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo" htmlFor="reason" className="sm:col-span-2">
          <Input id="reason" name="reason" defaultValue={v.reason} placeholder="Ex.: vacina, retorno, vômito há 2 dias" required />
        </Field>
        <Field label="Observações" htmlFor="notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={v.notes} />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : appointmentId ? "Salvar alterações" : "Marcar consulta"}
      </Button>
    </form>
  );
}
