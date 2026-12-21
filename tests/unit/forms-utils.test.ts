import { describe, expect, it } from "vitest";
import { formFields, optionalDecimal, optionalMoney, optionalText, requiredMoney } from "@/lib/forms";
import { isClinicRole, isRole } from "@/lib/roles";
import { slugify } from "@/lib/utils";
import { memberSchema } from "@/app/painel/usuarios/schema";

describe("campos de formulário", () => {
  it("texto opcional: vazio vira null", () => {
    expect(optionalText.parse("  ")).toBeNull();
    expect(optionalText.parse(" oi ")).toBe("oi");
    expect(optionalText.parse(undefined)).toBeNull();
  });

  it("decimal aceita vírgula e respeita o máximo", () => {
    expect(optionalDecimal("Peso", 100).parse("12,5")).toBe(12.5);
    expect(optionalDecimal("Peso", 100).parse("")).toBeNull();
    expect(optionalDecimal("Peso", 100).safeParse("101").error?.issues[0].message).toBe("Peso inválido.");
    expect(optionalDecimal("Peso", 100).safeParse("-1").success).toBe(false);
  });

  it("dinheiro obrigatório precisa ser maior que zero", () => {
    expect(requiredMoney("o valor").parse("1.234,56")).toBe(1234.56);
    expect(requiredMoney("o valor").safeParse("0").error?.issues[0].message).toBe("Informe o valor maior que zero.");
    expect(optionalMoney("Preço").parse("")).toBeNull();
  });

  it("formFields devolve o que foi digitado como texto", () => {
    const data = new FormData();
    data.set("name", "Ana");
    expect(formFields(data, ["name", "phone"])).toEqual({ name: "Ana", phone: "" });
  });
});

describe("ficha da equipe", () => {
  const base = { name: "Ana Lima", email: "ANA@Clinica.dev", role: "RECEPCAO", cpf: "52998224725", phone: "11988887777" };

  it("normaliza e-mail, CPF e telefone", () => {
    expect(memberSchema.parse(base)).toMatchObject({ email: "ana@clinica.dev", cpf: "529.982.247-25", phone: "(11) 98888-7777" });
  });

  it("veterinário precisa de CRMV e UF", () => {
    const result = memberSchema.safeParse({ ...base, role: "VETERINARIO" });
    expect(result.error?.issues[0].message).toBe("Para veterinários, informe o CRMV e a UF do registro.");
    expect(memberSchema.safeParse({ ...base, role: "VETERINARIO", crmv: "12345", crmvUf: "sp" }).data?.crmvUf).toBe("SP");
  });

  it("não aceita o perfil de admin do sistema", () => {
    expect(memberSchema.safeParse({ ...base, role: "ADMIN_SISTEMA" }).success).toBe(false);
  });
});

describe("utilitários", () => {
  it("slug sem acentos", () => {
    expect(slugify("Clínica São Francisco & Cia")).toBe("clinica-sao-francisco-cia");
  });

  it("perfis", () => {
    expect(isRole("ADMIN_SISTEMA")).toBe(true);
    expect(isClinicRole("ADMIN_SISTEMA")).toBe(false);
    expect(isRole("hacker")).toBe(false);
  });
});
