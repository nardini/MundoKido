/** Resultado de um formulário. `fields` devolve o que foi digitado para o formulário não ser apagado em caso de erro. */
export type FormState = { error?: string; success?: string; fields?: Record<string, string> } | null;
