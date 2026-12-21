import { describe, expect, it } from "vitest";
import { auditValue, diffChanges, parseChanges } from "@/lib/audit-diff";
import { auditEntityHref, formatAuditValue } from "@/lib/audit-labels";

describe("auditValue", () => {
  it("trata vazio, nulo e espaços como a mesma coisa", () => {
    expect(auditValue("")).toBeNull();
    expect(auditValue("   ")).toBeNull();
    expect(auditValue(null)).toBeNull();
    expect(auditValue(undefined)).toBeNull();
  });

  it("datas puras viram AAAA-MM-DD e horários viram ISO", () => {
    expect(auditValue(new Date("2026-05-01T00:00:00Z"))).toBe("2026-05-01");
    expect(auditValue(new Date("2026-05-01T13:30:00Z"))).toBe("2026-05-01T13:30:00.000Z");
  });

  it("decimais do banco e números do formulário comparam igual", () => {
    const decimal = { toString: () => "12.50" };
    expect(auditValue(decimal)).toBe("12.5");
    expect(auditValue(12.5)).toBe("12.5");
  });

  it("booleanos viram sim/não", () => {
    expect(auditValue(true)).toBe("sim");
    expect(auditValue(false)).toBe("não");
  });
});

describe("diffChanges", () => {
  it("lista só o que mudou, com o nome amigável do campo", () => {
    const before = { name: "Rex", weightKg: { toString: () => "10.00" }, breed: null, updatedAt: new Date() };
    const after = { name: "Rex", weightKg: 12, breed: "" };
    expect(diffChanges(before, after)).toEqual([{ field: "weightKg", label: "Peso (kg)", from: "10", to: "12" }]);
  });

  it("ignora campos que o formulário não enviou", () => {
    expect(diffChanges({ name: "A", phone: "1" }, { name: "B" })).toEqual([{ field: "name", label: "Nome", from: "A", to: "B" }]);
  });

  it("sem 'antes' (criação), tudo que tem valor aparece como novo", () => {
    expect(diffChanges(null, { name: "Ana", notes: "" })).toEqual([{ field: "name", label: "Nome", from: null, to: "Ana" }]);
  });

  it("nunca guarda o valor de campos sensíveis", () => {
    const changes = diffChanges({ pixKey: "ana@pix.com", bankAccount: null }, { pixKey: "nova@pix.com", bankAccount: "1234-5" });
    expect(changes).toEqual([
      { field: "pixKey", label: "Chave Pix", from: "(alterado)", to: "(alterado)" },
      { field: "bankAccount", label: "Conta", from: null, to: "(alterado)" },
    ]);
    expect(JSON.stringify(changes)).not.toContain("pix.com");
  });

  it("campo sem nome amigável usa o nome técnico", () => {
    expect(diffChanges({ foo: 1 }, { foo: 2 })[0].label).toBe("foo");
  });
});

describe("parseChanges", () => {
  it("aceita só a lista no formato esperado", () => {
    expect(parseChanges(null)).toEqual([]);
    expect(parseChanges({ a: 1 })).toEqual([]);
    expect(parseChanges([{ field: "name", label: "Nome", from: "A", to: "B" }, { bogus: true }, 3])).toEqual([
      { field: "name", label: "Nome", from: "A", to: "B" },
    ]);
  });
});

describe("formatAuditValue", () => {
  it("traduz listas, datas e dinheiro", () => {
    expect(formatAuditValue("species", "GATO")).toBe("Gato");
    expect(formatAuditValue("role", "RECEPCAO")).toBe("Recepção");
    expect(formatAuditValue("status", "CANCELADA")).toBe("Cancelada");
    expect(formatAuditValue("birthDate", "2020-02-29")).toBe("29/02/2020");
    expect(formatAuditValue("startsAt", "2027-03-10T17:00:00.000Z", { timeZone: "America/Sao_Paulo" })).toBe("10/03/2027, 14:00");
    expect(formatAuditValue("salePrice", "1234.5").replace(/\u00a0/g, " ")).toBe("R$ 1.234,50");
    expect(formatAuditValue("name", null)).toBe("—");
  });

  it("troca ids por nomes quando informados", () => {
    expect(formatAuditValue("vetId", "abc", { names: new Map([["abc", "Dra. Ana"]]) })).toBe("Dra. Ana");
  });
});

describe("auditEntityHref", () => {
  it("aponta para a página do item", () => {
    expect(auditEntityHref("pet", "p1")).toBe("/painel/pets/p1");
    expect(auditEntityHref("recebimento", "c1")).toBe("/painel/financeiro/cobrancas/c1");
    expect(auditEntityHref("horario", "x")).toBeNull();
    expect(auditEntityHref("pet", null)).toBeNull();
  });
});
