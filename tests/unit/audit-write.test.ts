import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@/lib/db", () => ({ db: { auditLog: { create: (...args: unknown[]) => create(...args) } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }) }));

const { audit } = await import("@/lib/audit");
const actor = { id: "u1", name: "Ana", role: "ADMIN_CLINICA" as const, clinicId: "c1" };

describe("audit()", () => {
  beforeEach(() => create.mockReset());

  it("grava quem fez, a clínica e o IP de origem", async () => {
    await audit(actor, { action: "CRIAR", entity: "tutor", entityId: "t1", summary: "Cadastrou o tutor Maria" });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ clinicId: "c1", userId: "u1", userName: "Ana", userRole: "ADMIN_CLINICA", entityId: "t1", ip: "198.51.100.1" }),
    });
  });

  it("não grava edição sem mudança", async () => {
    await audit(actor, { action: "EDITAR", entity: "tutor", summary: "Editou", changes: [] });
    expect(create).not.toHaveBeenCalled();
  });

  it("se o banco falhar, a ação principal continua", async () => {
    create.mockRejectedValueOnce(new Error("banco fora do ar"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(audit(actor, { action: "STATUS", entity: "pet", summary: "x" })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("admin do sistema pode registrar na clínica do item", async () => {
    await audit({ ...actor, role: "ADMIN_SISTEMA", clinicId: null }, { action: "STATUS", entity: "clinica", clinicId: "c9", summary: "Suspendeu" });
    expect(create.mock.calls[0][0].data.clinicId).toBe("c9");
  });
});
