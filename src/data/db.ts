import Dexie, { type EntityTable } from "dexie";
import { canTransition, checkStock, validateDraft, type OrderDraft } from "../domain/order";
import { DEFAULT_SETTINGS, type Order, type Product, type Settings, type Status } from "../domain/types";

/**
 * Banco local (IndexedDB, via Dexie). É a "fonte da verdade" do app:
 * tudo funciona sem internet, e as telas se atualizam sozinhas com useLiveQuery.
 */
interface Meta {
  key: string;
  value: unknown;
}

export class BalcaoDB extends Dexie {
  products!: EntityTable<Product, "id">;
  orders!: EntityTable<Order, "id">;
  meta!: EntityTable<Meta, "key">;

  constructor(name = "balcao") {
    super(name);
    this.version(1).stores({
      products: "id, name, category, active",
      orders: "id, &number, status, createdAt",
      meta: "key",
    });
  }
}

export let db = new BalcaoDB();

/** Usado nos testes para começar sempre com um banco limpo. */
export function switchDatabase(name: string) {
  db.close();
  db = new BalcaoDB(name);
  return db;
}

export const newId = () => crypto.randomUUID();

// ---------- Configurações ----------

export async function getSettings(): Promise<Settings> {
  const row = await db.meta.get("settings");
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
}

export async function saveSettings(s: Settings) {
  await db.meta.put({ key: "settings", value: s });
}

// ---------- Produtos ----------

export async function saveProduct(p: Omit<Product, "id" | "createdAt"> & Partial<Pick<Product, "id" | "createdAt">>) {
  const product: Product = { ...p, id: p.id ?? newId(), createdAt: p.createdAt ?? Date.now() };
  await db.products.put(product);
  return product;
}

export const deleteProduct = (id: string) => db.products.delete(id);

// ---------- Pedidos ----------

export class OrderError extends Error {
  constructor(public problems: string[]) {
    super(problems.join(" "));
  }
}

/**
 * Cria o pedido numa transação: valida, confere e baixa o estoque e gera o
 * número sequencial. Se algo falhar, nada é gravado (tudo ou nada).
 */
export async function createOrder(draft: OrderDraft & { customerPhone?: string; notes?: string }, now = Date.now()) {
  const errors = validateDraft(draft);
  if (errors.length) throw new OrderError(errors);

  return db.transaction("rw", db.products, db.orders, db.meta, async () => {
    const ids = draft.items.map((i) => i.productId);
    const products = (await db.products.bulkGet(ids)).filter((p): p is Product => !!p);
    const problems = checkStock(draft.items, products);
    if (problems.length) {
      throw new OrderError(
        problems.map((p) =>
          p.available === 0 ? `"${p.name}" está sem estoque.` : `"${p.name}": só há ${p.available} em estoque (pedido: ${p.requested}).`,
        ),
      );
    }
    for (const item of draft.items) {
      const p = products.find((x) => x.id === item.productId)!;
      if (p.stock !== null) await db.products.update(p.id, { stock: p.stock - item.qty });
    }
    const last = (await db.meta.get("lastOrderNumber"))?.value as number | undefined;
    const number = (last ?? 0) + 1;
    await db.meta.put({ key: "lastOrderNumber", value: number });

    const order: Order = {
      id: newId(),
      number,
      customerName: draft.customerName.trim(),
      customerPhone: draft.customerPhone?.trim() || undefined,
      items: draft.items,
      fulfillment: draft.fulfillment,
      address: draft.fulfillment === "entrega" ? draft.address?.trim() : undefined,
      deliveryFeeCents: draft.fulfillment === "entrega" ? draft.deliveryFeeCents : 0,
      payment: draft.payment,
      changeForCents: draft.payment === "dinheiro" ? draft.changeForCents : undefined,
      notes: draft.notes?.trim() || undefined,
      status: "novo",
      history: [{ status: "novo", at: now }],
      createdAt: now,
    };
    await db.orders.add(order);
    return order;
  });
}

/** Muda o status. Ao cancelar, o estoque dos itens volta para os produtos. */
export async function setStatus(orderId: string, to: Status, now = Date.now()) {
  return db.transaction("rw", db.products, db.orders, async () => {
    const order = await db.orders.get(orderId);
    if (!order) throw new OrderError(["Pedido não encontrado."]);
    if (!canTransition(order.status, to)) {
      throw new OrderError([`Não é possível passar de "${order.status}" para "${to}".`]);
    }
    if (to === "cancelado") {
      for (const item of order.items) {
        const p = await db.products.get(item.productId);
        if (p && p.stock !== null) await db.products.update(p.id, { stock: p.stock + item.qty });
      }
    }
    const updated: Order = { ...order, status: to, history: [...order.history, { status: to, at: now }] };
    await db.orders.put(updated);
    return updated;
  });
}

// ---------- Backup ----------

export interface Backup {
  app: "balcao";
  version: 1;
  exportedAt: number;
  settings: Settings;
  lastOrderNumber: number;
  products: (Omit<Product, "image"> & { image?: string })[];
  orders: Order[];
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

export async function exportBackup(): Promise<Backup> {
  const products = await db.products.toArray();
  return {
    app: "balcao",
    version: 1,
    exportedAt: Date.now(),
    settings: await getSettings(),
    lastOrderNumber: ((await db.meta.get("lastOrderNumber"))?.value as number) ?? 0,
    products: await Promise.all(
      products.map(async ({ image, ...p }) => ({ ...p, ...(image ? { image: await blobToDataUrl(image) } : {}) })),
    ),
    orders: await db.orders.toArray(),
  };
}

export async function importBackup(data: unknown) {
  const b = data as Backup;
  if (b?.app !== "balcao" || b.version !== 1 || !Array.isArray(b.products) || !Array.isArray(b.orders)) {
    throw new OrderError(["Arquivo de backup inválido."]);
  }
  const products: Product[] = await Promise.all(
    b.products.map(async ({ image, ...p }) => ({ ...p, ...(image ? { image: await dataUrlToBlob(image) } : {}) })),
  );
  await db.transaction("rw", db.products, db.orders, db.meta, async () => {
    await Promise.all([db.products.clear(), db.orders.clear(), db.meta.clear()]);
    await db.products.bulkAdd(products);
    await db.orders.bulkAdd(b.orders);
    await db.meta.bulkPut([
      { key: "settings", value: b.settings },
      { key: "lastOrderNumber", value: b.lastOrderNumber },
    ]);
  });
}

export async function clearAll() {
  await db.transaction("rw", db.products, db.orders, db.meta, async () => {
    await Promise.all([db.products.clear(), db.orders.clear(), db.meta.clear()]);
  });
}
