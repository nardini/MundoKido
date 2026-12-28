/**
 * Escolhe o banco de cada ambiente.
 *
 * Nos previews da Vercel (ambiente de desenvolvimento) o app só aceita DEV_DATABASE_URL e nunca
 * cai no banco de produção: sem a variável, ou se ela apontar para o mesmo banco, dá erro.
 * Nos outros ambientes (produção, computador, testes) vale DATABASE_URL.
 */

type Env = Record<string, string | undefined>;

export const isPreview = (env: Env = process.env) => env.VERCEL_ENV === "preview";

function parse(name: string, value: string) {
  try {
    return new URL(value);
  } catch {
    // Sem mostrar o valor: ele contém a senha.
    throw new Error(
      `${name} não é um endereço de banco válido. Copie de novo a string do Session pooler; se a senha tiver símbolos (@ # / ? %), troque por uma só com letras e números.`,
    );
  }
}

/** Identifica o banco. No Supabase usa o código do projeto, igual no pooler e na conexão direta. */
function databaseId(url: URL) {
  const project = /^postgres\.([a-z0-9]+)$/.exec(url.username) ?? /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
  return project ? `supabase:${project[1]}` : `${url.hostname}:${url.port || "5432"}${url.pathname}`;
}

export function databaseUrl(env: Env = process.env): string | undefined {
  if (!isPreview(env)) return env.DATABASE_URL;

  const dev = env.DEV_DATABASE_URL?.trim();
  if (!dev) {
    throw new Error("Falta a variável DEV_DATABASE_URL (Preview) na Vercel. Os previews não usam o banco de produção.");
  }
  if (/\[?YOUR-PASSWORD\]?/i.test(dev)) {
    throw new Error("Em DEV_DATABASE_URL, troque [YOUR-PASSWORD] pela senha do banco de desenvolvimento.");
  }
  const devUrl = parse("DEV_DATABASE_URL", dev);
  if (env.DATABASE_URL && databaseId(devUrl) === databaseId(parse("DATABASE_URL", env.DATABASE_URL))) {
    throw new Error("DEV_DATABASE_URL aponta para o banco de produção. Use a string do projeto de desenvolvimento.");
  }
  return dev;
}
