import { describe, expect, it } from "vitest";
import { allocateInstallments, splitAmount } from "@/lib/finance";
import { formatMonth, moneyInput, moneyInWords, parseMoney, round2 } from "@/lib/finance-labels";

describe("parseMoney", () => {
  it.each([
    ["1.234,56", 1234.56],
    ["R$ 80", 80],
    ["80.5", 80.5],
    ["1.000", 1000],
    ["0,1", 0.1],
    ["12,345", 12.35],
  ])("%s -> %s", (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it("vazio ou texto inválido vira null", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney(null)).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });
});

describe("splitAmount", () => {
  it("divide em parcelas iguais e a última leva os centavos", () => {
    expect(splitAmount(100, 3)).toEqual([33.33, 33.33, 33.34]);
    expect(splitAmount(10, 1)).toEqual([10]);
    expect(splitAmount(0.05, 2)).toEqual([0.02, 0.03]);
  });

  it("a soma das parcelas é sempre o total", () => {
    for (const [total, count] of [[99.99, 7], [1234.56, 12], [0.01, 1], [500, 24]]) {
      const sum = round2(splitAmount(total, count).reduce((a, b) => a + b, 0));
      expect(sum).toBe(total);
    }
  });
});

describe("allocateInstallments", () => {
  const installments = [
    { id: "b", number: 2, dueDate: new Date("2027-02-10T00:00:00Z"), amount: 50 },
    { id: "a", number: 1, dueDate: new Date("2027-01-10T00:00:00Z"), amount: 50 },
    { id: "c", number: 3, dueDate: new Date("2027-03-10T00:00:00Z"), amount: 50 },
  ];

  it("quita as parcelas da mais antiga para a mais nova e marca atrasadas", () => {
    const view = allocateInstallments(installments, 70, "2027-02-15");
    expect(view.map((v) => [v.number, v.paid, v.state, v.overdue])).toEqual([
      [1, 50, "PAGA", false],
      [2, 20, "PARCIAL", true],
      [3, 0, "ABERTA", false],
    ]);
  });
});

describe("valores por extenso (recibo)", () => {
  it.each([
    [1, "um real"],
    [0.5, "cinquenta centavos"],
    [100, "cem reais"],
    [101.01, "cento e um reais e um centavo"],
    [1000, "mil reais"],
    [1210, "mil duzentos e dez reais"],
    [2030, "dois mil e trinta reais"],
    [1_000_000, "um milhão de reais"],
    [0, "zero real"],
  ])("%s -> %s", (value, words) => {
    expect(moneyInWords(value)).toBe(words);
  });
});

describe("outros formatos", () => {
  it("mês da competência e campo de dinheiro", () => {
    expect(formatMonth("2026-12")).toBe("Dezembro de 2026");
    expect(moneyInput(80)).toBe("80,00");
    expect(moneyInput(null)).toBe("");
  });
});
