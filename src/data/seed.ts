import type { Fulfillment, Payment, Status } from "../domain/types";
import { clearAll, createOrder, db, saveProduct, saveSettings, setStatus } from "./db";

/** Loja fictícia para quem quer ver o app funcionando na hora. */
const PRODUCTS = [
  { name: "Bolo de cenoura com chocolate", category: "Bolos", priceCents: 4500, stock: 6, description: "Fatia generosa, cobertura de brigadeiro." },
  { name: "Bolo de milho", category: "Bolos", priceCents: 3800, stock: 4 },
  { name: "Bolo de rolo (fatia)", category: "Bolos", priceCents: 900, stock: 20 },
  { name: "Coxinha de frango", category: "Salgados", priceCents: 700, stock: 40 },
  { name: "Pastel de queijo", category: "Salgados", priceCents: 800, stock: 30 },
  { name: "Empada de camarão", category: "Salgados", priceCents: 1000, stock: 15 },
  { name: "Tapioca de carne de sol", category: "Salgados", priceCents: 1600, stock: null, description: "Feita na hora, com queijo coalho." },
  { name: "Brigadeiro gourmet", category: "Doces", priceCents: 350, stock: 60 },
  { name: "Cocada de forno", category: "Doces", priceCents: 600, stock: 0 },
  { name: "Pudim de leite (fatia)", category: "Doces", priceCents: 1200, stock: 10 },
  { name: "Suco de cajá 500 ml", category: "Bebidas", priceCents: 800, stock: null },
  { name: "Café coado", category: "Bebidas", priceCents: 400, stock: null },
];

const NAMES = ["Ana Clara", "João Pedro", "Maria Eduarda", "Francisco", "Luiza", "Raimundo", "Beatriz", "Antônio", "Cícera", "Pedro Henrique"];

/** Gerador pseudoaleatório com semente fixa: os dados de exemplo saem sempre iguais. */
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function seedDemo(now = Date.now()) {
  // Uma transação só: a tela recebe tudo de uma vez, e se algo falhar nada fica pela metade.
  return db.transaction("rw", db.products, db.orders, db.meta, () => fillDemo(now));
}

async function fillDemo(now: number) {
  await clearAll();
  await saveSettings({
    storeName: "Doceria Flor de Sal (exemplo)",
    whatsapp: "(88) 99999-0000",
    deliveryFeeCents: 500,
    pixKey: "loja@exemplo.com",
    address: "Rua das Flores, 123 — Centro",
  });
  const products = [];
  // Estoque alto durante a geração do histórico; o estoque "real" é aplicado no fim.
  for (const p of PRODUCTS) products.push(await saveProduct({ ...p, stock: p.stock === null ? null : 999, active: true }));

  const rand = rng(42);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const DAY = 86_400_000;
  for (let d = 6; d >= 0; d--) {
    const count = 3 + Math.floor(rand() * 5);
    for (let n = 0; n < count; n++) {
      const at = now - d * DAY - Math.floor(rand() * 8 * 3_600_000);
      if (at > now) continue;
      const items = new Map<string, { productId: string; name: string; priceCents: number; qty: number }>();
      const lines = 1 + Math.floor(rand() * 3);
      for (let l = 0; l < lines; l++) {
        const p = pick(products.filter((x) => x.name !== "Cocada de forno"));
        const prev = items.get(p.id);
        items.set(p.id, { productId: p.id, name: p.name, priceCents: p.priceCents, qty: (prev?.qty ?? 0) + 1 + Math.floor(rand() * 3) });
      }
      const fulfillment: Fulfillment = rand() < 0.4 ? "entrega" : "retirada";
      const payment: Payment = pick(["pix", "pix", "dinheiro", "cartao"] as Payment[]);
      const order = await createOrder(
        {
          customerName: pick(NAMES),
          items: [...items.values()],
          fulfillment,
          address: fulfillment === "entrega" ? "Rua Exemplo, 45 — Bairro Novo" : undefined,
          deliveryFeeCents: 500,
          payment,
        },
        at,
      );
      // Pedidos antigos já foram entregues; os de hoje ficam em andamento.
      const path: Status[] =
        d === 0 ? (["novo", "preparando", "pronto"].slice(0, 1 + Math.floor(rand() * 3)) as Status[]) : rand() < 0.08 ? ["novo", "cancelado"] : ["novo", "preparando", "pronto", "entregue"];
      for (let i = 1; i < path.length; i++) await setStatus(order.id, path[i], at + i * 600_000);
    }
  }
  for (let i = 0; i < PRODUCTS.length; i++) {
    await saveProduct({ ...products[i], stock: PRODUCTS[i].stock });
  }
}
