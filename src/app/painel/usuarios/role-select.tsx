"use client";

import { Select } from "@/components/ui/form";
import { CLINIC_ROLES, ROLE_LABELS, type ClinicRole } from "@/lib/roles";
import { changeRole } from "./actions";

export function RoleSelect({ userId, role }: { userId: string; role: ClinicRole }) {
  return (
    <form action={changeRole}>
      <input type="hidden" name="userId" value={userId} />
      <Select
        name="role"
        defaultValue={role}
        aria-label="Perfil"
        className="h-8 w-40"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {CLINIC_ROLES.map((r) => (
          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
        ))}
      </Select>
    </form>
  );
}
