import { beforeEach, describe, expect, it } from "vitest";
import { createOrder, db, exportBackup, getSettings, importBackup, OrderError, saveProduct, saveSettings, setStatus, switchDatabase } from "./db";
import { seedDemo } from "./seed";

let n = 0;
beforeEach(() => {
  switchDatabase(`teste-${n++}`);
});

const draft = (productId: string, qty: number) => ({
  customerName: "Ana",
  items: [{ productId, name: "Coxinha", priceCents: 700, qty }],
  fulfillment: "retirada" as const,
  deliveryFeeCents: 0,
  payment: "pix" as const,
});

describe("pedidos no banco local", () => {
  it("cria pedido com número sequencial e baixa o estoque", async () => {
    const p = await saveProduct({ name: "Coxinha", category: "Salgados", priceCents: 700, stock: 10, active: true });
    const a = await createOrder(draft(p.id, 3));
    const b = await createOrder(draft(p.id, 2));
    expect([a.number, b.number]).toEqual([1, 2]);
    expect((await db.products.get(p.id))?.stock).toBe(5);
  });

  it("não grava nada se faltar estoque (transação)", async () => {
    const p = await saveProduct({ name: "Coxinha", category: "Salgados", priceCents: 700, stock: 2, active: true });
    await expect(createOrder(draft(p.id, 5))).rejects.toBeInstanceOf(OrderError);
    expect(await db.orders.count()).toBe(0);
    expect((await db.products.get(p.id))?.stock).toBe(2);
  });

  it("devolve o estoque ao cancelar", async () => {
    const p = await saveProduct({ name: "Coxinha", category: "Salgados", priceCents: 700, stock: 10, active: true });
    const o = await createOrder(draft(p.id, 4));
    await setStatus(o.id, "cancelado");
    expect((await db.products.get(p.id))?.stock).toBe(10);
    const saved = await db.orders.get(o.id);
    expect(saved?.history.map((h) => h.status)).toEqual(["novo", "cancelado"]);
  });

  it("bloqueia transições inválidas", async () => {
    const p = await saveProduct({ name: "Coxinha", category: "Salgados", priceCents: 700, stock: null, active: true });
    const o = await createOrder(draft(p.id, 1));
    await expect(setStatus(o.id, "entregue")).rejects.toThrow(/Não é possível/);
  });
});

describe("backup", () => {
  it("exporta e importa tudo", async () => {
    await saveSettings({ storeName: "Loja Backup", whatsapp: "88999991234", deliveryFeeCents: 300 });
    const p = await saveProduct({ name: "Bolo", category: "Bolos", priceCents: 4000, stock: 3, active: true });
    await createOrder(draft(p.id, 1));
    const backup = JSON.parse(JSON.stringify(await exportBackup()));

    switchDatabase(`teste-${n++}`);
    await importBackup(backup);
    expect((await getSettings()).storeName).toBe("Loja Backup");
    expect(await db.products.count()).toBe(1);
    expect(await db.orders.count()).toBe(1);
    // O contador continua de onde parou.
    expect((await createOrder(draft(p.id, 1))).number).toBe(2);
  });

  it("recusa arquivos que não são backup", async () => {
    await expect(importBackup({ foo: 1 })).rejects.toThrow("Arquivo de backup inválido.");
  });
});

describe("dados de exemplo", () => {
  it("geram loja, produtos e histórico de pedidos", async () => {
    await seedDemo(new Date("2026-12-10T15:00:00").getTime());
    expect(await db.products.count()).toBe(12);
    expect(await db.orders.count()).toBeGreaterThan(15);
    const cocada = await db.products.where("name").equals("Cocada de forno").first();
    expect(cocada?.stock).toBe(0);
  });
});
