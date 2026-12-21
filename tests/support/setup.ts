import { afterAll, beforeEach, vi } from "vitest";
import { RedirectError, session } from "./session";

// Os testes de integração usam o banco de testes.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

vi.mock("next/navigation", async () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new RedirectError("/404");
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {}, refresh: () => {} }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": session.ip }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

// O login de verdade (Better Auth) fica de fora: a sessão é a pessoa definida em `session`.
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => (session.userId ? { user: { id: session.userId }, session: { userId: session.userId } } : null),
    },
  },
}));

vi.mock("@/lib/users", () => ({
  createUserWithPassword: vi.fn(),
  setUserPassword: vi.fn(async () => {}),
  revokeUserSessions: vi.fn(async () => {}),
}));

beforeEach(async () => {
  session.userId = null;
  const { resetDatabase } = await import("./factories");
  await resetDatabase();
});

afterAll(async () => {
  const { db } = await import("@/lib/db");
  await db.$disconnect();
});
