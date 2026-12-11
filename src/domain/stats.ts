import { total } from "./order";
import type { Order } from "./types";

const DAY = 24 * 60 * 60 * 1000;

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export interface Summary {
  revenueCents: number;
  orders: number;
  averageTicketCents: number;
  cancelled: number;
  byDay: { day: number; revenueCents: number; orders: number }[];
  topProducts: { name: string; qty: number; revenueCents: number }[];
}

/** Resumo de vendas dos últimos `days` dias (pedidos cancelados não contam como venda). */
export function summarize(orders: Order[], now: number, days = 7): Summary {
  const from = startOfDay(now) - (days - 1) * DAY;
  const inRange = orders.filter((o) => o.createdAt >= from && o.createdAt <= now);
  const valid = inRange.filter((o) => o.status !== "cancelado");
  const revenueCents = valid.reduce((s, o) => s + total(o), 0);

  const byDay = Array.from({ length: days }, (_, i) => ({ day: from + i * DAY, revenueCents: 0, orders: 0 }));
  for (const o of valid) {
    const idx = Math.floor((startOfDay(o.createdAt) - from) / DAY);
    // Math.round lida com a hora a mais/a menos do horário de verão.
    const slot = byDay[Math.min(days - 1, Math.max(0, Math.round(idx)))];
    slot.revenueCents += total(o);
    slot.orders += 1;
  }

  const products = new Map<string, { name: string; qty: number; revenueCents: number }>();
  for (const o of valid) {
    for (const i of o.items) {
      const p = products.get(i.productId) ?? { name: i.name, qty: 0, revenueCents: 0 };
      p.qty += i.qty;
      p.revenueCents += i.priceCents * i.qty;
      products.set(i.productId, p);
    }
  }

  return {
    revenueCents,
    orders: valid.length,
    averageTicketCents: valid.length ? Math.round(revenueCents / valid.length) : 0,
    cancelled: inRange.length - valid.length,
    byDay,
    topProducts: [...products.values()].sort((a, b) => b.qty - a.qty || b.revenueCents - a.revenueCents).slice(0, 5),
  };
}

