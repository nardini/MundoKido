import { describe, expect, it } from "vitest";
import { databaseUrl } from "@/lib/database-url";

const PROD = "postgresql://postgres.prodref:segredo@aws-0-us-west-2.pooler.supabase.com:5432/postgres";
const DEV = "postgresql://postgres.devref:segredo@aws-0-us-west-2.pooler.supabase.com:5432/postgres";

describe("databaseUrl", () => {
  it("usa DATABASE_URL fora dos previews, mesmo com DEV_DATABASE_URL definida", () => {
    expect(databaseUrl({ VERCEL_ENV: "production", DATABASE_URL: PROD, DEV_DATABASE_URL: DEV })).toBe(PROD);
    expect(databaseUrl({ DATABASE_URL: PROD })).toBe(PROD);
  });

  it("usa DEV_DATABASE_URL nos previews", () => {
    expect(databaseUrl({ VERCEL_ENV: "preview", DATABASE_URL: PROD, DEV_DATABASE_URL: ` ${DEV}\n` })).toBe(DEV);
    expect(databaseUrl({ VERCEL_ENV: "preview", DEV_DATABASE_URL: DEV })).toBe(DEV);
  });

  it("nunca cai no banco de produção em um preview", () => {
    const preview = { VERCEL_ENV: "preview", DATABASE_URL: PROD };
    expect(() => databaseUrl(preview)).toThrow("Falta a variável DEV_DATABASE_URL");
    expect(() => databaseUrl({ ...preview, DEV_DATABASE_URL: PROD })).toThrow("banco de produção");
    expect(() =>
      databaseUrl({ ...preview, DEV_DATABASE_URL: "postgresql://postgres:x@db.prodref.supabase.co:5432/postgres" }),
    ).toThrow("banco de produção");
  });

  it("explica endereços errados sem mostrar a senha", () => {
    const preview = { VERCEL_ENV: "preview", DATABASE_URL: PROD };
    expect(() => databaseUrl({ ...preview, DEV_DATABASE_URL: DEV.replace("segredo", "[YOUR-PASSWORD]") })).toThrow("troque");
    expect(() => databaseUrl({ ...preview, DEV_DATABASE_URL: "segredo" })).toThrow(/^(?!.*segredo).*válido/);
  });
});
