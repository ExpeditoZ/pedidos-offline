import type { Order, OrderItem, Product, Status } from "./types";

export const STATUS_LABEL: Record<Status, string> = {
  novo: "Novo",
  preparando: "Preparando",
  pronto: "Pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

/** Fluxo permitido do pedido. Entregue e cancelado são estados finais. */
const FLOW: Record<Status, Status[]> = {
  novo: ["preparando", "cancelado"],
  preparando: ["pronto", "cancelado"],
  pronto: ["entregue", "cancelado"],
  entregue: [],
  cancelado: [],
};

export const nextStatuses = (s: Status): Status[] => FLOW[s];
export const canTransition = (from: Status, to: Status) => FLOW[from].includes(to);
export const isOpen = (s: Status) => s !== "entregue" && s !== "cancelado";

export const subtotal = (items: OrderItem[]) => items.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
export const itemCount = (items: OrderItem[]) => items.reduce((n, i) => n + i.qty, 0);

export function total(order: Pick<Order, "items" | "fulfillment" | "deliveryFeeCents">) {
  return subtotal(order.items) + (order.fulfillment === "entrega" ? order.deliveryFeeCents : 0);
}

/** Troco a devolver quando o cliente paga em dinheiro. */
export function change(order: Pick<Order, "items" | "fulfillment" | "deliveryFeeCents" | "payment" | "changeForCents">) {
  if (order.payment !== "dinheiro" || !order.changeForCents) return 0;
  return Math.max(0, order.changeForCents - total(order));
}

/** Adiciona (ou soma) um produto ao carrinho. */
export function addToCart(cart: OrderItem[], p: Pick<Product, "id" | "name" | "priceCents">, qty = 1): OrderItem[] {
  const found = cart.find((i) => i.productId === p.id);
  if (found) return setQty(cart, p.id, found.qty + qty);
  return [...cart, { productId: p.id, name: p.name, priceCents: p.priceCents, qty }];
}

export function setQty(cart: OrderItem[], productId: string, qty: number): OrderItem[] {
  if (qty <= 0) return cart.filter((i) => i.productId !== productId);
  return cart.map((i) => (i.productId === productId ? { ...i, qty } : i));
}

export interface StockProblem {
  productId: string;
  name: string;
  requested: number;
  available: number;
}

/** Confere se há estoque para todos os itens. Produtos sem controle (stock null) sempre passam. */
export function checkStock(items: OrderItem[], products: Product[]): StockProblem[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const problems: StockProblem[] = [];
  for (const item of items) {
    const p = byId.get(item.productId);
    if (!p) {
      problems.push({ productId: item.productId, name: item.name, requested: item.qty, available: 0 });
    } else if (p.stock !== null && p.stock < item.qty) {
      problems.push({ productId: p.id, name: p.name, requested: item.qty, available: p.stock });
    }
  }
  return problems;
}

export interface OrderDraft {
  customerName: string;
  items: OrderItem[];
  fulfillment: Order["fulfillment"];
  address?: string;
  deliveryFeeCents: number;
  payment: Order["payment"];
  changeForCents?: number;
}

/** Validação do formulário de pedido; devolve as mensagens de erro para a tela. */
export function validateDraft(d: OrderDraft): string[] {
  const errors: string[] = [];
  if (!d.customerName.trim()) errors.push("Informe o nome do cliente.");
  if (d.items.length === 0) errors.push("Adicione pelo menos um produto.");
  if (d.fulfillment === "entrega" && !d.address?.trim()) errors.push("Informe o endereço de entrega.");
  if (d.items.some((i) => !Number.isInteger(i.qty) || i.qty <= 0)) errors.push("Quantidades devem ser números inteiros maiores que zero.");
  if (d.payment === "dinheiro" && d.changeForCents && d.changeForCents < total(d)) {
    errors.push("O valor para troco é menor que o total do pedido.");
  }
  return errors;
}
