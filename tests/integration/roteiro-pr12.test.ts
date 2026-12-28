import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createExpense, deleteExpense, payExpense, unpayExpense } from "@/app/painel/financeiro/despesas/actions";
import CashFlowPage from "@/app/painel/financeiro/caixa/page";
import ExpensesPage from "@/app/painel/financeiro/despesas/page";
import { addChargeItem, createCharge, receivePayment } from "@/app/painel/financeiro/actions";
import { saveTutor } from "@/app/painel/tutores/actions";
import { db } from "@/lib/db";
import { actAs, createClinicTeam, createTutor, expectRedirect, form } from "../support/factories";

// O código entre colchetes é o do cenário na página "Controle de testes".

const bill = (over: Record<string, string> = {}) =>
  form({ description: "Aluguel da sala", category: "ALUGUEL", supplier: "", amount: "1.500,00", dueDate: "2026-01-31", repeat: "1", notes: "", ...over });

const expenses = () => db.expense.findMany({ orderBy: { dueDate: "asc" } });
const day = (d: Date | null) => d?.toISOString().slice(0, 10);
const props = (searchParams: Record<string, string> = {}) =>
  ({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }) as never;
const html = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(await page).replace(/\u00a0|&nbsp;/g, " ");

describe("PR 12: contas a pagar e fluxo de caixa", () => {
  it("[PR12-01] conta repetida por 3 meses vira 3 contas, uma por mês", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    expect(await createExpense(null, bill({ repeat: "3" }))).toMatchObject({ success: "Conta lançada para os próximos 3 meses." });
    const rows = await expenses();
    // Dia 31 vira o último dia dos meses mais curtos.
    expect(rows.map((e) => day(e.dueDate))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(rows.map((e) => Number(e.amount))).toEqual([1500, 1500, 1500]);
  });

  it("[PR12-02] pagar registra data e forma, e desfazer volta para em aberto", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    await createExpense(null, bill());
    const [{ id }] = await expenses();
    const payment = () => form({ paidAt: "2026-01-30", paidMethod: "PIX" });
    expect(await payExpense(id, null, payment())).toMatchObject({ success: "Pagamento registrado." });
    const [paid] = await expenses();
    expect([day(paid.paidAt), paid.paidMethod, paid.paidById]).toEqual(["2026-01-30", "PIX", admin.id]);
    expect(await payExpense(id, null, payment())).toMatchObject({ error: "Conta não encontrada ou já paga." });

    await unpayExpense(form({ expenseId: id }));
    expect((await expenses())[0]).toMatchObject({ paidAt: null, paidMethod: null });
  });

  it("[PR12-03] excluir esta e as próximas mantém as contas anteriores", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    await createExpense(null, bill({ repeat: "4" }));
    const all = await expenses();
    await deleteExpense(form({ expenseId: all[2].id, proximas: "1" }));
    expect((await expenses()).map((e) => e.id)).toEqual([all[0].id, all[1].id]);
  });

  it("[PR12-04] conta vencida de outro mês aparece em destaque na lista", async () => {
    const { admin } = await createClinicTeam();
    actAs(admin);
    await createExpense(null, bill({ description: "Conta de luz atrasada", dueDate: "2026-01-10" }));
    const page = await html(ExpensesPage(props()));
    expect(page).toContain("Vencidas em meses anteriores");
    expect(page).toContain("Conta de luz atrasada");
  });

  it("[PR12-05] fluxo de caixa soma o recebido, o pago e o saldo do mês", async () => {
    const { clinic, admin } = await createClinicTeam();
    const tutor = await createTutor(clinic.id, { name: "Carla" });
    actAs(admin);
    const url = await expectRedirect(createCharge(null, form({ tutorId: tutor.id, petId: "", description: "" })));
    const chargeId = url.split("/").at(-1)!;
    await addChargeItem(chargeId, null, form({ source: "outro", description: "Consulta", quantity: "1", unitPrice: "200,00" }));
    await expectRedirect(receivePayment(chargeId, null, form({ amount: "200", method: "PIX" })));

    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    await createExpense(null, bill({ description: "Conta de água", amount: "80,00", dueDate: today }));
    await payExpense((await expenses())[0].id, null, form({ paidAt: today, paidMethod: "PIX" }));

    const page = await html(CashFlowPage(props()));
    for (const text of ["Recebimento · Carla", "Conta de água", "R$ 200,00", "R$ 80,00", "R$ 120,00"]) expect(page).toContain(text);
  });

  it("[PR12-06] recepção e veterinário não abrem nem alteram as despesas", async () => {
    const { reception, vet } = await createClinicTeam();
    for (const person of [reception, vet]) {
      actAs(person);
      expect(await expectRedirect(ExpensesPage(props()))).toMatch(/^\/painel/);
      expect(await expectRedirect(CashFlowPage(props()))).toMatch(/^\/painel/);
      expect(await expectRedirect(createExpense(null, bill()))).toMatch(/^\/painel/);
    }
    expect(await expenses()).toHaveLength(0);
  });
});

describe("PR 12: endereço do tutor", () => {
  it("[PR12-08] endereço com CEP é salvo em campos e em uma linha", async () => {
    const { reception } = await createClinicTeam();
    actAs(reception);
    const values = { name: "Pedro Teste", phone: "11900000000", email: "", cpf: "", zipCode: "01310100", street: "Avenida Paulista", addressNumber: "1000", complement: "", district: "Bela Vista", city: "São Paulo", state: "sp", notes: "" };
    expect(await saveTutor(null, null, form({ ...values, zipCode: "0131" }))).toMatchObject({ error: "CEP inválido." });
    await expectRedirect(saveTutor(null, null, form(values)));
    expect(await db.tutor.findFirstOrThrow()).toMatchObject({
      zipCode: "01310-100",
      state: "SP",
      address: "Avenida Paulista, 1000 - Bela Vista, São Paulo/SP - CEP 01310-100",
    });
  });
});
