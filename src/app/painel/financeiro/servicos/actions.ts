"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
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

  try {
    await db.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.serviceItem.updateMany({ where: { clinicId: user.clinicId, isDefault: true }, data: { isDefault: false } });
      }
      if (serviceId) await tx.serviceItem.update({ where: { id: serviceId, clinicId: user.clinicId }, data });
      else await tx.serviceItem.create({ data: { ...data, clinicId: user.clinicId } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Já existe um serviço com esse nome.", fields };
    }
    throw error;
  }
  revalidatePath("/painel/financeiro/servicos");
  return { success: serviceId ? "Serviço atualizado." : "Serviço adicionado." };
}
