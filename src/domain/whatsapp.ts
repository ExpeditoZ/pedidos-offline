import { formatBRL } from "./money";
import { change, subtotal, total } from "./order";
import type { Order, Settings } from "./types";

const PAYMENT_LABEL = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão" } as const;

/**
 * Normaliza um telefone brasileiro para o formato do wa.me (55 + DDD + número).
 * Aceita "(88) 99999-1234", "88999991234", "+55 88 99999-1234"...
 */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) digits = "55" + digits;
  if (!/^55\d{10,11}$/.test(digits)) return null;
  return digits;
}

export function waLink(phone: string, text: string): string | null {
  const p = normalizePhone(phone);
  if (!p) return null;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

type MsgOrder = Pick<
  Order,
  "items" | "customerName" | "fulfillment" | "address" | "deliveryFeeCents" | "payment" | "changeForCents" | "notes"
> & { number?: number };

/** Monta a mensagem do pedido, pronta para o WhatsApp (o *texto* fica em negrito lá). */
export function orderMessage(order: MsgOrder, settings: Pick<Settings, "storeName" | "pixKey">): string {
  const lines: string[] = [];
  lines.push(`*Pedido${order.number ? ` #${order.number}` : ""} — ${settings.storeName}*`);
  lines.push(`Cliente: ${order.customerName}`);
  lines.push("");
  for (const i of order.items) {
    lines.push(`${i.qty}x ${i.name} — ${formatBRL(i.priceCents * i.qty)}`);
  }
  lines.push("");
  lines.push(`Subtotal: ${formatBRL(subtotal(order.items))}`);
  if (order.fulfillment === "entrega") {
    lines.push(`Entrega: ${order.deliveryFeeCents ? formatBRL(order.deliveryFeeCents) : "grátis"}`);
  }
  lines.push(`*Total: ${formatBRL(total(order))}*`);
  lines.push("");
  lines.push(order.fulfillment === "entrega" ? `Entregar em: ${order.address}` : "Vou retirar na loja");
  let pay = `Pagamento: ${PAYMENT_LABEL[order.payment]}`;
  const troco = change(order);
  if (order.payment === "dinheiro" && order.changeForCents) pay += ` (troco para ${formatBRL(order.changeForCents)} = ${formatBRL(troco)})`;
  if (order.payment === "pix" && settings.pixKey) pay += ` — chave: ${settings.pixKey}`;
  lines.push(pay);
  if (order.notes?.trim()) lines.push(`Obs.: ${order.notes.trim()}`);
  return lines.join("\n");
}
