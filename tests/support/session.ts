/** Pessoa "logada" no teste atual (o id do usuário no banco). */
export const session = { userId: null as string | null, ip: "203.0.113.7" };

/** Erro que o `redirect()` do Next lança; os testes conferem o endereço. */
export class RedirectError extends Error {
  constructor(public url: string) {
    super(`redirect: ${url}`);
  }
}
