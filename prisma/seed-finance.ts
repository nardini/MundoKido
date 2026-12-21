// Dados de demonstração do financeiro: serviços, preços, cobranças com recebimentos e fiado, dados fiscais e folha.
import type { PaymentMethod, Prisma, PrismaClient } from "../src/generated/prisma/client";
import { allocateInstallments, createChargeForRecord, recalcCharge, splitAmount } from "../src/lib/finance";
import { round2 } from "../src/lib/finance-labels";

const DAY = 86_400_000;

export async function seedFinance(db: PrismaClient, clinicId: string) {
  if (!(await db.serviceItem.count({ where: { clinicId } }))) {
    await db.serviceItem.createMany({
      data: [
        { clinicId, name: "Consulta", price: 150, isDefault: true },
        { clinicId, name: "Retorno", price: 80 },
        { clinicId, name: "Aplicação de vacina", price: 40 },
        { clinicId, name: "Exame de sangue (hemograma)", price: 120 },
        { clinicId, name: "Curativo", price: 60 },
        { clinicId, name: "Banho e tosa", price: 90 },
      ],
    });
  }

  const prices = { MEDICAMENTO: 6.5, VACINA: 95, MATERIAL: 4, OUTRO: 10 } as const;
  for (const [category, salePrice] of Object.entries(prices)) {
    await db.medication.updateMany({ where: { clinicId, category: category as keyof typeof prices, salePrice: null }, data: { salePrice } });
  }

  if (!(await db.clinicFiscal.findUnique({ where: { clinicId } }))) {
    await db.clinicFiscal.create({
      data: {
        clinicId,
        legalName: "Clínica Demo Vet Clin Ltda.",
        tradeName: "Clínica Demo Vet Clin",
        cnpj: "11.222.333/0001-81",
        municipalReg: "1.234.567-8",
        taxRegime: "SIMPLES_NACIONAL",
        cnae: "7500-1/00",
        serviceCode: "5.01",
        issRate: 2,
        fiscalAddress: "Rua dos Exemplos, 123, Vila Demonstração, São Paulo - SP, 01000-000",
        fiscalEmail: "financeiro@vetclin.dev",
        fiscalPhone: "(11) 0000-0000",
        techName: "Bruno Veterinário",
        techCrmv: "SP 12345",
        accountantName: "Escritório Contábil Exemplo",
        accountantEmail: "contador@exemplo.dev",
      },
    });
  }

  const payroll = {
    "admin@vetclin.dev": { employmentType: "CLT", baseSalary: 6500, payDay: 5, bankName: "Banco Exemplo", bankAgency: "0001", bankAccount: "12345-6" },
    "vet@vetclin.dev": { employmentType: "CLT", baseSalary: 7800, payDay: 5, pixKey: "vet@vetclin.dev" },
    "recepcao@vetclin.dev": { employmentType: "CLT", baseSalary: 2600, payDay: 5, pixKey: "(11) 91234-0003" },
  } as const;
  for (const [email, data] of Object.entries(payroll)) {
    await db.user.updateMany({ where: { email, clinicId, employmentType: null }, data });
  }

  await seedCharges(db, clinicId);
  await seedPayroll(db, clinicId);
  await seedExpenses(db, clinicId);
}

async function seedExpenses(db: PrismaClient, clinicId: string) {
  if (await db.expense.count({ where: { clinicId } })) return;
  const admin = await db.user.findFirst({ where: { clinicId, role: "ADMIN_CLINICA" } });
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = (monthOffset: number, d: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, d));

  // Contas mensais: 12 meses a partir do mês passado.
  const monthly = [
    { description: "Aluguel da sala", category: "ALUGUEL", supplier: "Imobiliária Exemplo", amount: 1800, d: 10 },
    { description: "Energia elétrica", category: "CONTAS_CONSUMO", supplier: "Distribuidora Exemplo", amount: 320, d: 15 },
    { description: "Água e esgoto", category: "CONTAS_CONSUMO", supplier: null, amount: 90, d: 20 },
    { description: "Internet e telefone", category: "CONTAS_CONSUMO", supplier: "Operadora Exemplo", amount: 120, d: 5 },
    { description: "Honorários do contador", category: "SERVICOS", supplier: "Escritório Contábil Exemplo", amount: 450, d: 7 },
  ] as const;
  const rows: Prisma.ExpenseCreateManyInput[] = monthly.flatMap((m) => {
    const seriesId = crypto.randomUUID();
    return Array.from({ length: 12 }, (_, i) => {
      const dueDate = day(i - 1, m.d);
      // Mês passado: tudo pago. Este mês: pago o que já venceu, menos a água (fica vencida para a demo).
      const paid = i === 0 || (i === 1 && dueDate < today && m.description !== "Água e esgoto");
      return {
        clinicId,
        description: m.description,
        category: m.category,
        supplier: m.supplier,
        amount: m.amount,
        dueDate,
        seriesId,
        installment: i + 1,
        paidAt: paid ? dueDate : null,
        paidMethod: paid ? ("PIX" as const) : null,
        paidById: paid ? (admin?.id ?? null) : null,
        createdById: admin?.id ?? null,
      };
    });
  });
  rows.push(
    {
      clinicId, description: "Compra de medicamentos e vacinas", category: "FORNECEDORES", supplier: "Distribuidora Vet Exemplo",
      amount: 1240, dueDate: day(0, 25),
      paidAt: null, paidMethod: null, paidById: null, createdById: admin?.id ?? null,
    },
    {
      clinicId, description: "Manutenção da autoclave", category: "MANUTENCAO", supplier: "Técnico Exemplo",
      amount: 280, dueDate: day(-1, 18),
      paidAt: day(-1, 18), paidMethod: "DINHEIRO", paidById: admin?.id ?? null, createdById: admin?.id ?? null,
    },
  );
  await db.expense.createMany({ data: rows });
}

async function seedCharges(db: PrismaClient, clinicId: string) {
  if (await db.charge.count({ where: { clinicId } })) return;
  const reception = await db.user.findFirstOrThrow({ where: { clinicId, role: "RECEPCAO" } });
  const consulta = await db.serviceItem.findFirstOrThrow({ where: { clinicId, isDefault: true } });
  const vacina = await db.serviceItem.findFirst({ where: { clinicId, name: "Aplicação de vacina" } });

  // Atendimentos do prontuário + consultas concluídas sem prontuário, em ordem de data.
  const records = await db.medicalRecord.findMany({ where: { clinicId }, select: { id: true, date: true } });
  const appointments = await db.appointment.findMany({
    where: { clinicId, status: "CONCLUIDA", medicalRecord: null, startsAt: { lt: new Date() } },
    select: { id: true, startsAt: true, reason: true, petId: true, pet: { select: { name: true, tutorId: true } } },
    orderBy: { startsAt: "desc" },
    take: 24,
  });
  const sources = [
    ...records.map((r) => ({ date: r.date, record: r, appointment: null })),
    ...appointments.map((a) => ({ date: a.startsAt, record: null, appointment: a })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  const chargeIds: { id: string; date: Date }[] = [];
  for (const source of sources) {
    const id = await db.$transaction(async (tx) => {
      if (source.record) {
        const charge = await createChargeForRecord(tx, { clinicId, recordId: source.record.id, userId: reception.id });
        return charge?.id ?? null;
      }
      const a = source.appointment!;
      const last = await tx.charge.aggregate({ where: { clinicId }, _max: { number: true } });
      const items = [{ kind: "SERVICO" as const, serviceId: consulta.id, description: consulta.name, quantity: 1, unitPrice: consulta.price, total: consulta.price }];
      if (a.reason === "Vacinação" && vacina) {
        items.push({ kind: "SERVICO", serviceId: vacina.id, description: vacina.name, quantity: 1, unitPrice: vacina.price, total: vacina.price });
      }
      const charge = await tx.charge.create({
        data: {
          clinicId,
          number: (last._max.number ?? 0) + 1,
          tutorId: a.pet.tutorId,
          petId: a.petId,
          appointmentId: a.id,
          description: `Atendimento de ${a.pet.name} · ${a.reason}`,
          createdById: reception.id,
          items: { create: items },
        },
      });
      await recalcCharge(tx, charge.id);
      return charge.id;
    });
    if (id) {
      await db.charge.update({ where: { id }, data: { createdAt: source.date } });
      chargeIds.push({ id, date: source.date });
    }
  }

  // Recebimentos: a maioria paga na hora; algumas no fiado; as mais recentes ficam em aberto.
  const methods: PaymentMethod[] = ["PIX", "DINHEIRO", "CARTAO_DEBITO", "PIX", "CARTAO_CREDITO", "CARTAO_CREDITO_PARCELADO"];
  let receipt = 0;
  const now = Date.now();
  for (const [index, { id, date }] of chargeIds.entries()) {
    const charge = await db.charge.findUniqueOrThrow({ where: { id } });
    const total = Number(charge.total);
    if (total <= 0 || now - date.getTime() < 2 * DAY) continue; // recentes: em aberto
    const paidAt = new Date(date.getTime() + 20 * 60_000);
    const fiado = index % 7 === 3;
    if (fiado) {
      // Entrada de 30% e o resto em 3 parcelas mensais. A primeira vence 15 dias depois do atendimento.
      const entry = round2(total * 0.3);
      await db.payment.create({
        data: { clinicId, chargeId: id, receiptNumber: ++receipt, amount: entry, method: "DINHEIRO", paidAt, receivedById: reception.id, notes: "Entrada do fiado" },
      });
      const parts = splitAmount(round2(total - entry), 3);
      await db.chargeInstallment.createMany({
        data: [
          { chargeId: id, number: 0, dueDate: new Date(paidAt.toISOString().slice(0, 10)), amount: entry },
          ...parts.map((amount, i) => ({
            chargeId: id,
            number: i + 1,
            dueDate: new Date(new Date(date.getTime() + (15 + 30 * i) * DAY).toISOString().slice(0, 10)),
            amount,
          })),
        ],
      });
      // Se a primeira parcela já venceu há mais de 10 dias, ela foi paga (as outras ficam em aberto ou atrasadas).
      const installments = await db.chargeInstallment.findMany({ where: { chargeId: id } });
      const today = new Date().toISOString().slice(0, 10);
      const view = allocateInstallments(installments, entry, today);
      const first = view.find((i) => i.number === 1);
      if (first && first.dueDate.getTime() < now - 10 * DAY && index % 2 === 0) {
        await db.payment.create({
          data: { clinicId, chargeId: id, receiptNumber: ++receipt, amount: first.amount, method: "PIX", paidAt: first.dueDate, receivedById: reception.id, notes: "1ª parcela do fiado" },
        });
      }
    } else {
      const method = methods[index % methods.length];
      await db.payment.create({
        data: {
          clinicId,
          chargeId: id,
          receiptNumber: ++receipt,
          amount: total,
          method,
          cardInstallments: method === "CARTAO_CREDITO_PARCELADO" ? 3 : null,
          paidAt,
          receivedById: reception.id,
        },
      });
    }
    await db.$transaction((tx) => recalcCharge(tx, id));
  }
}

async function seedPayroll(db: PrismaClient, clinicId: string) {
  if (await db.payrollEntry.count({ where: { clinicId } })) return;
  const staff = await db.user.findMany({ where: { clinicId, active: true }, select: { id: true, baseSalary: true } });
  const now = new Date();
  const month = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
  const previous = month(-1);
  const current = month(0);
  for (const person of staff) {
    const base = Number(person.baseSalary ?? 0);
    if (!base) continue;
    const inss = round2(Math.min(base * 0.09, 950));
    const vt = round2(base * 0.06);
    const items = [
      { kind: "DESCONTO" as const, description: "INSS", amount: inss },
      { kind: "DESCONTO" as const, description: "Vale-transporte", amount: vt },
    ];
    await db.payrollEntry.create({
      data: {
        clinicId,
        userId: person.id,
        month: previous,
        baseSalary: base,
        net: round2(base - inss - vt),
        paidAt: new Date(`${current}-05T00:00:00Z`),
        paidMethod: "TRANSFERENCIA",
        items: { create: items },
      },
    });
    await db.payrollEntry.create({ data: { clinicId, userId: person.id, month: current, baseSalary: base, net: base } });
  }
}
