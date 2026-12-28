import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isValidEmail, maskCep, maskCpf, maskEmail, maskPhone } from "@/lib/documents";

// O código entre colchetes é o do cenário na página "Controle de testes".

const type = (mask: (v: string) => string, keys: string) => [...keys].reduce((value, key) => mask(value + key), "");

describe("PR 12: máscaras", () => {
  it("[PR12-07] telefone, CPF e CEP se formatam tecla a tecla", () => {
    expect(type(maskPhone, "11987654321")).toBe("(11) 98765-4321");
    expect(type(maskPhone, "1133334444")).toBe("(11) 3333-4444");
    expect(type(maskCpf, "52998224725")).toBe("529.982.247-25");
    expect(type(maskCep, "01310100")).toBe("01310-100");
    expect(maskCpf("529982247259999")).toBe("529.982.247-25");
  });

  it("[PR12-09] e-mail incompleto é identificado", () => {
    expect(maskEmail(" Pedro@Exemplo.COM ")).toBe("pedro@exemplo.com");
    expect(["pedro", "pedro@", "pedro@exemplo", "pedro@exemplo.com"].map(isValidEmail)).toEqual([false, false, false, true]);
  });
});

const PROD = "postgresql://postgres.prodref:segredo@host.exemplo:5432/postgres";
const DEV = "postgresql://postgres.devref:segredo@host.exemplo:5432/postgres";

/** Roda o build da Vercel de verdade, com um `npx` falso que só anota o comando e o banco que recebeu. */
function vercelBuild(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "vercel-build-"));
  try {
    const log = join(dir, "log");
    writeFileSync(join(dir, "npx"), `#!/bin/sh\necho "$* | $DATABASE_URL" >> "${log}"\n`);
    chmodSync(join(dir, "npx"), 0o755);
    const base = { ...process.env };
    for (const key of ["DATABASE_URL", "DEV_DATABASE_URL", "TEST_DATABASE_URL", "VERCEL_ENV"]) delete base[key];
    const run = spawnSync(process.execPath, ["--import", "tsx", resolve("scripts/vercel-build.ts")], {
      env: { ...base, ...env, PATH: `${dir}:${process.env.PATH}` } as NodeJS.ProcessEnv,
      encoding: "utf8",
    });
    const commands = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
    return { ok: run.status === 0, commands, output: run.stdout + run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("PR 14: build da Vercel e o banco de produção", () => {
  it("[PR14-01] preview nunca manda comando para o banco de produção", { timeout: 30_000 }, () => {
    const semBanco = vercelBuild({ VERCEL_ENV: "preview", DATABASE_URL: PROD });
    expect(semBanco.ok).toBe(false);
    expect(semBanco.commands).toEqual([]);

    const comBanco = vercelBuild({ VERCEL_ENV: "preview", DATABASE_URL: PROD, DEV_DATABASE_URL: DEV });
    expect(comBanco.output).toContain("Banco de desenvolvimento");
    const migrations = comBanco.commands.filter((c) => c.startsWith("prisma"));
    expect(migrations).toEqual([`prisma migrate deploy | ${DEV}`, `prisma db seed | ${DEV}`]);
  });

  it("[PR14-02] produção aplica migrações e seed antes de compilar", { timeout: 30_000 }, () => {
    const build = vercelBuild({ VERCEL_ENV: "production", DATABASE_URL: PROD, DEV_DATABASE_URL: DEV });
    expect(build.ok).toBe(true);
    expect(build.commands).toEqual([`prisma migrate deploy | ${PROD}`, `prisma db seed | ${PROD}`, `next build | ${PROD}`]);
  });
});
