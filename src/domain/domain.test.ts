import { describe, expect, it } from "vitest";
import { formatBRL, parseBRL } from "./money";
import { addToCart, canTransition, change, checkStock, nextStatuses, setQty, subtotal, total, validateDraft } from "./order";
import { decodeCatalog, encodeCatalog, toShared } from "./share";
import { summarize } from "./stats";
import type { Order, Product } from "./types";
import { normalizePhone, orderMessage, waLink } from "./whatsapp";

const produto = (over: Partial<Product> = {}): Product => ({
  id: "p1",
  name: "Coxinha",
  category: "Salgados",
  priceCents: 700,
  stock: 10,
  active: true,
  createdAt: 0,
  ...over,
});

describe("dinheiro", () => {
  it("formata em reais", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(5)).toBe("R$ 0,05");
  });

  it("entende vários jeitos de digitar valores", () => {
    expect(parseBRL("12,50")).toBe(1250);
    expect(parseBRL("R$ 1.234,5")).toBe(123450);
    expect(parseBRL("7")).toBe(700);
    expect(parseBRL("12.5")).toBe(1250);
    expect(parseBRL("1.000")).toBe(100000);
  });

  it("rejeita valores inválidos", () => {
    expect(parseBRL("abc")).toBeNull();
    expect(parseBRL("1,2,3")).toBeNull();
    expect(parseBRL("")).toBeNull();
  });

  it("não sofre com erro de ponto flutuante", () => {
    expect(parseBRL("0,1")! + parseBRL("0,2")!).toBe(30);
  });
});

describe("carrinho e totais", () => {
  it("soma quantidades do mesmo produto", () => {
    let cart = addToCart([], produto());
    cart = addToCart(cart, produto(), 2);
    expect(cart).toEqual([{ productId: "p1", name: "Coxinha", priceCents: 700, qty: 3 }]);
  });

  it("remove o item quando a quantidade chega a zero", () => {
    const cart = addToCart([], produto());
    expect(setQty(cart, "p1", 0)).toEqual([]);
  });

  it("só cobra entrega quando é entrega", () => {
    const items = [{ productId: "p1", name: "X", priceCents: 1000, qty: 2 }];
    expect(subtotal(items)).toBe(2000);
    expect(total({ items, fulfillment: "entrega", deliveryFeeCents: 500 })).toBe(2500);
    expect(total({ items, fulfillment: "retirada", deliveryFeeCents: 500 })).toBe(2000);
  });

  it("calcula o troco", () => {
    const items = [{ productId: "p1", name: "X", priceCents: 1750, qty: 1 }];
    expect(change({ items, fulfillment: "retirada", deliveryFeeCents: 0, payment: "dinheiro", changeForCents: 2000 })).toBe(250);
    expect(change({ items, fulfillment: "retirada", deliveryFeeCents: 0, payment: "pix", changeForCents: 2000 })).toBe(0);
  });
});

describe("estoque e validação", () => {
  it("aponta itens sem estoque suficiente", () => {
    const items = [{ productId: "p1", name: "Coxinha", priceCents: 700, qty: 12 }];
    expect(checkStock(items, [produto()])).toEqual([{ productId: "p1", name: "Coxinha", requested: 12, available: 10 }]);
  });

  it("ignora produtos sem controle de estoque", () => {
    const items = [{ productId: "p1", name: "Café", priceCents: 400, qty: 500 }];
    expect(checkStock(items, [produto({ stock: null })])).toEqual([]);
  });

  it("valida o formulário do pedido", () => {
    const errors = validateDraft({ customerName: " ", items: [], fulfillment: "entrega", deliveryFeeCents: 0, payment: "pix" });
    expect(errors).toHaveLength(3);
  });

  it("recusa troco menor que o total", () => {
    const items = [{ productId: "p1", name: "X", priceCents: 3000, qty: 1 }];
    const errors = validateDraft({ customerName: "Ana", items, fulfillment: "retirada", deliveryFeeCents: 0, payment: "dinheiro", changeForCents: 2000 });
    expect(errors).toEqual(["O valor para troco é menor que o total do pedido."]);
  });
});

describe("fluxo de status", () => {
  it("segue a ordem novo → preparando → pronto → entregue", () => {
    expect(nextStatuses("novo")).toEqual(["preparando", "cancelado"]);
    expect(canTransition("pronto", "entregue")).toBe(true);
    expect(canTransition("novo", "entregue")).toBe(false);
  });

  it("não deixa mexer em pedido entregue ou cancelado", () => {
    expect(nextStatuses("entregue")).toEqual([]);
    expect(canTransition("cancelado", "novo")).toBe(false);
  });
});

describe("WhatsApp", () => {
  it("normaliza telefones brasileiros", () => {
    expect(normalizePhone("(88) 99999-1234")).toBe("5588999991234");
    expect(normalizePhone("+55 88 3333-1234")).toBe("558833331234");
    expect(normalizePhone("123")).toBeNull();
  });

  it("gera o link wa.me com o texto codificado", () => {
    expect(waLink("88999991234", "Olá, tudo bem?")).toBe("https://wa.me/5588999991234?text=Ol%C3%A1%2C%20tudo%20bem%3F");
    expect(waLink("abc", "x")).toBeNull();
  });

  it("monta a mensagem do pedido", () => {
    const msg = orderMessage(
      {
        number: 7,
        customerName: "Ana",
        items: [{ productId: "p1", name: "Coxinha", priceCents: 700, qty: 3 }],
        fulfillment: "entrega",
        address: "Rua A, 10",
        deliveryFeeCents: 500,
        payment: "dinheiro",
        changeForCents: 5000,
      },
      { storeName: "Loja X" },
    );
    expect(msg).toContain("*Pedido #7 — Loja X*");
    expect(msg).toContain("3x Coxinha — R$ 21,00");
    expect(msg).toContain("*Total: R$ 26,00*");
    expect(msg).toContain("troco para R$ 50,00 = R$ 24,00");
    expect(msg).toContain("Entregar em: Rua A, 10");
  });
});

describe("vitrine compartilhável", () => {
  it("codifica e decodifica o catálogo sem perder dados", async () => {
    const shared = toShared({ storeName: "Loja X", whatsapp: "88999991234", deliveryFeeCents: 500 }, [
      produto(),
      produto({ id: "p2", name: "Inativo", active: false }),
      produto({ id: "p3", name: "Esgotado", stock: 0 }),
    ]);
    const data = await encodeCatalog(shared);
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/); // seguro para URL
    const back = await decodeCatalog(data);
    expect(back).toEqual(shared);
    expect(back.p.map((p) => p.n)).toEqual(["Coxinha", "Esgotado"]);
    expect(back.p[1].out).toBe(1);
  });

  it("compacta catálogos grandes", async () => {
    const products = Array.from({ length: 80 }, (_, i) => produto({ id: `id-${i}`, name: `Produto número ${i}`, category: "Categoria" }));
    const data = await encodeCatalog(toShared({ storeName: "L", whatsapp: "", deliveryFeeCents: 0 }, products));
    expect(data.length).toBeLessThan(JSON.stringify(products).length / 3);
  });

  it("rejeita links corrompidos", async () => {
    await expect(decodeCatalog("nao-e-um-catalogo")).rejects.toThrow();
  });
});

describe("resumo de vendas", () => {
  const now = new Date("2026-12-10T15:00:00").getTime();
  const pedido = (over: Partial<Order>): Order => ({
    id: Math.random().toString(),
    number: 1,
    customerName: "X",
    items: [{ productId: "p1", name: "Coxinha", priceCents: 1000, qty: 1 }],
    fulfillment: "retirada",
    deliveryFeeCents: 0,
    payment: "pix",
    status: "entregue",
    history: [],
    createdAt: now,
    ...over,
  });

  it("soma faturamento, ticket médio e ignora cancelados", () => {
    const s = summarize(
      [
        pedido({}),
        pedido({ items: [{ productId: "p2", name: "Bolo", priceCents: 3000, qty: 1 }] }),
        pedido({ status: "cancelado" }),
        pedido({ createdAt: now - 30 * 86_400_000 }), // fora do período
      ],
      now,
    );
    expect(s.revenueCents).toBe(4000);
    expect(s.orders).toBe(2);
    expect(s.averageTicketCents).toBe(2000);
    expect(s.cancelled).toBe(1);
    expect(s.byDay).toHaveLength(7);
    expect(s.byDay[6].revenueCents).toBe(4000);
  });

  it("ordena os mais vendidos por quantidade", () => {
    const s = summarize(
      [pedido({ items: [{ productId: "a", name: "A", priceCents: 100, qty: 1 }, { productId: "b", name: "B", priceCents: 100, qty: 5 }] })],
      now,
    );
    expect(s.topProducts.map((p) => p.name)).toEqual(["B", "A"]);
  });
});
