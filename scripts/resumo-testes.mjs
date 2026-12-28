// Resume os testes automáticos do roteiro (nomes com o código do cenário, ex.: "[PR12-01] ...").
// Uso: node scripts/resumo-testes.mjs resultado-1.json resultado-2.json   (relatórios JSON do Vitest)
// O bloco de texto gerado pode ser colado na página "Controle de testes".
import { existsSync, readFileSync } from "node:fs";

const files = process.argv.slice(2).filter((file) => existsSync(file));
const tests = files.flatMap((file) => JSON.parse(readFileSync(file, "utf8")).testResults.flatMap((r) => r.assertionResults));

// Um cenário só passa se todos os testes com o código dele passarem.
const scenarios = new Map();
for (const test of tests) {
  const code = /\[(PR\d+-\d+)\]\s*(.*)/.exec(test.title);
  if (!code || (test.status !== "passed" && test.status !== "failed")) continue;
  const before = scenarios.get(code[1]);
  scenarios.set(code[1], { title: before?.title ?? code[2], ok: (before?.ok ?? true) && test.status === "passed" });
}

const env = process.env;
const run = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : "local";
const count = (status) => tests.filter((t) => t.status === status).length;
const rows = [...scenarios].sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }));

console.log(`## Testes automáticos

${count("passed")} passaram e ${count("failed")} falharam, somando os testes gerais e os do roteiro.

| Cenário | Resultado | O que foi conferido |
| --- | --- | --- |
${rows.map(([id, s]) => `| ${id} | ${s.ok ? "✅ Passou" : "❌ Falhou"} | ${s.title} |`).join("\n")}

Para levar à página Controle de testes, copie o bloco abaixo e cole em "Trazer resultado automático":

\`\`\`
VETCLIN-TESTES ${new Date().toISOString()} ${run}
${rows.map(([id, s]) => `${id} ${s.ok ? "passou" : "falhou"}`).join("\n")}
\`\`\``);
