"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { formatMoney } from "@/lib/finance-labels";
import { formFields, optionalMoney } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome do serviço."),
  price: optionalMoney("Preço").refine((v) => v !== null, "Informe o preço."),
  isDefault: z.string().optional(),
  active: z.string().optional(),
});

/** Cria (serviceId null) ou atualiza um serviço. Só um serviço pode ser o padrão do atendimento. */
export async function saveService(serviceId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, ["name", "price", "isDefault", "active"]);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const isDefault = parsed.data.isDefault === "on";
  const active = serviceId ? parsed.data.active === "on" : true;
  const data = { name: parsed.data.name, price: parsed.data.price!, isDefault: isDefault && active, active };

  const before = serviceId ? await db.serviceItem.findFirst({ where: { id: serviceId, clinicId: user.clinicId } }) : null;
  if (serviceId && !before) return { error: "Serviço não encontrado.", fields };

  let savedId = serviceId ?? "";
  try {
    await db.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.serviceItem.updateMany({ where: { clinicId: user.clinicId, isDefault: true }, data: { isDefault: false } });
      }
      if (serviceId) await tx.serviceItem.update({ where: { id: serviceId, clinicId: user.clinicId }, data });
      else savedId = (await tx.serviceItem.create({ data: { ...data, clinicId: user.clinicId } })).id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Já existe um serviço com esse nome.", fields };
    }
    throw error;
  }
  await audit(user, {
    action: before ? "EDITAR" : "CRIAR",
    entity: "servico",
    entityId: savedId,
    summary: before ? `Editou o serviço ${data.name}` : `Cadastrou o serviço ${data.name} (${formatMoney(data.price)})`,
    changes: before ? diffChanges(before, data) : null,
  });
  revalidatePath("/painel/financeiro/servicos");
  return { success: serviceId ? "Serviço atualizado." : "Serviço adicionado." };
}
