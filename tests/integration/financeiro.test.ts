import { describe, expect, it } from "vitest";
import {
  addChargeItem,
  cancelCharge,
  createCharge,
  receivePayment,
  reversePayment,
  setChargeDiscount,
  setInstallmentPlan,
} from "@/app/painel/financeiro/actions";
import { db } from "@/lib/db";
import { actAs, auditRows, createClinicTeam, createTutor, expectRedirect, form } from "../support/factories";

async function chargeWithItem(total = "200,00") {
  const team = await createClinicTeam();
  const tutor = await createTutor(team.clinic.id, { name: "Carla" });
  actAs(team.reception);
  const url = await expectRedirect(createCharge(null, form({ tutorId: tutor.id, petId: "", description: "" })));
  const chargeId = url.split("/").at(-1)!;
  await addChargeItem(chargeId, null, form({ source: "outro", description: "Banho e tosa", quantity: "1", unitPrice: total }));
  return { ...team, tutor, chargeId };
}

const charge = (id: string) => db.charge.findUniqueOrThrow({ where: { id } });

describe("financeiro", () => {
  it("cobrança avulsa recebe itens, pagamentos parciais e fica paga", async () => {
    const { chargeId } = await chargeWithItem("200,00");
    expect(Number((await charge(chargeId)).total)).toBe(200);

    await expectRedirect(receivePayment(chargeId, null, form({ amount: "50", method: "PIX" })));
    expect(await charge(chargeId)).toMatchObject({ status: "PARCIAL" });

    expect(await receivePayment(chargeId, null, form({ amount: "151", method: "DINHEIRO" }))).toMatchObject({
      error: "O valor passa do saldo em aberto (150,00).",
    });

    await expectRedirect(receivePayment(chargeId, null, form({ amount: "150", method: "DINHEIRO" })));
    const paid = await charge(chargeId);
    expect(paid.status).toBe("PAGA");
    expect(Number(paid.paid)).toBe(200);

    const receipts = await db.payment.findMany({ where: { chargeId }, orderBy: { receiptNumber: "asc" } });
    expect(receipts.map((p) => p.receiptNumber)).toEqual([1, 2]);
  });

  it("cada passo do financeiro fica na auditoria com valores", async () => {
    const { clinic, admin, chargeId } = await chargeWithItem("200,00");
    await setChargeDiscount(chargeId, null, form({ discount: "20" }));
    await expectRedirect(receivePayment(chargeId, null, form({ amount: "30", method: "PIX" })));
    const payment = await db.payment.findFirstOrThrow({ where: { chargeId } });

    actAs(admin);
    await reversePayment(payment.id, null, form({ reason: "Pix devolvido" }));

    const summaries = (await auditRows(clinic.id)).map((l) => l.summary.replace(/\u00a0/g, " "));
    expect(summaries).toEqual([
      "Criou a cobrança nº 1",
      "Adicionou à cobrança nº 1: 1 × Banho e tosa (R$ 200,00)",
      "Mudou o desconto da cobrança nº 1",
      "Recebeu R$ 30,00 (PIX) da cobrança nº 1, recibo nº 1",
      "Estornou o recibo nº 1 (R$ 30,00) da cobrança nº 1: Pix devolvido",
    ]);
    const discountLog = (await auditRows(clinic.id))[2];
    expect(discountLog.changes).toEqual([{ field: "discount", label: "Desconto", from: "0", to: "20" }]);
    expect(await charge(chargeId)).toMatchObject({ status: "ABERTA" });
  });

  it("estorno e cancelamento são só do admin", async () => {
    const { chargeId } = await chargeWithItem();
    await expectRedirect(receivePayment(chargeId, null, form({ amount: "10", method: "PIX" })));
    const payment = await db.payment.findFirstOrThrow({ where: { chargeId } });

    expect(await expectRedirect(reversePayment(payment.id, null, form({ reason: "teste" })))).toBe("/painel?erro=sem-permissao");
    expect(await expectRedirect(cancelCharge(chargeId, null, form({ reason: "teste" })))).toBe("/painel?erro=sem-permissao");
  });

  it("não cancela cobrança com recebimento ativo", async () => {
    const { admin, chargeId } = await chargeWithItem();
    await expectRedirect(receivePayment(chargeId, null, form({ amount: "10", method: "PIX" })));
    actAs(admin);
    expect(await cancelCharge(chargeId, null, form({ reason: "Desistiu" }))).toEqual({
      error: "Estorne os recebimentos antes de cancelar a cobrança.",
    });
  });

  it("fiado divide o saldo em parcelas e a última fica com os centavos", async () => {
    const { chargeId } = await chargeWithItem("100,00");
    await setInstallmentPlan(chargeId, null, form({ count: "3", firstDue: "2027-01-31" }));
    const parts = await db.chargeInstallment.findMany({ where: { chargeId }, orderBy: { number: "asc" } });
    expect(parts.map((p) => [p.dueDate.toISOString().slice(0, 10), Number(p.amount)])).toEqual([
      ["2027-01-31", 33.33],
      ["2027-02-28", 33.33],
      ["2027-03-31", 33.34],
    ]);
  });

  it("veterinário não mexe no financeiro", async () => {
    const { vet, tutor } = await chargeWithItem();
    actAs(vet);
    expect(await expectRedirect(createCharge(null, form({ tutorId: tutor.id })))).toBe("/painel?erro=sem-permissao");
  });
});
