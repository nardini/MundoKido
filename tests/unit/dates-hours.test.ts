import { describe, expect, it } from "vitest";
import { addDays, dayRange, formatAge, isDateInput, localToUtc, toDateInput, toDateTimeInput } from "@/lib/dates";
import { DEFAULT_HOURS, describeHours, hoursFor, weekdayOf } from "@/lib/hours";

describe("fuso da clínica", () => {
  it("converte o horário local para UTC e volta", () => {
    const utc = localToUtc("2026-12-17T14:30", "America/Sao_Paulo");
    expect(utc.toISOString()).toBe("2026-12-17T17:30:00.000Z");
    expect(toDateTimeInput(utc, "America/Sao_Paulo")).toBe("2026-12-17T14:30");
    expect(localToUtc("2026-07-01T08:00", "America/Manaus").toISOString()).toBe("2026-07-01T12:00:00.000Z");
  });

  it("um horário perto da meia-noite cai no dia certo", () => {
    expect(toDateInput(new Date("2026-12-18T02:00:00Z"), "America/Sao_Paulo")).toBe("2026-12-17");
  });

  it("intervalo do dia cobre 24 horas locais", () => {
    const { start, end } = dayRange("2026-12-17", "America/Sao_Paulo") as { start: Date; end: Date };
    expect(start.toISOString()).toBe("2026-12-17T03:00:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(86_400_000);
  });

  it("soma dias atravessando meses e anos", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("valida AAAA-MM-DD", () => {
    expect(isDateInput("2026-12-17")).toBe(true);
    expect(isDateInput("17/12/2026")).toBe(false);
  });

  it("idade em meses e anos", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    expect(formatAge(new Date("2026-12-01T00:00:00Z"), now)).toBe("menos de 1 mês");
    expect(formatAge(new Date("2026-06-17T00:00:00Z"), now)).toBe("6 meses");
    expect(formatAge(new Date("2024-12-18T00:00:00Z"), now)).toBe("1 ano");
  });
});

describe("horário de funcionamento", () => {
  it("usa o dia especial quando existe, senão a semana padrão", () => {
    const specials = new Map([["2026-12-25", { open: false, opensAt: null, closesAt: null, note: "Natal" }]]);
    const christmas = hoursFor("2026-12-25", DEFAULT_HOURS, specials as never);
    expect(christmas).toMatchObject({ open: false, special: true, note: "Natal" });
    expect(describeHours(christmas)).toBe("Fechado");

    const regular = hoursFor("2026-12-21", DEFAULT_HOURS, new Map());
    expect(weekdayOf("2026-12-21")).toBe(1); // segunda-feira
    expect(regular.special).toBe(false);
  });
});
