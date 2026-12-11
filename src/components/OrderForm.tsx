import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { formatBRL, parseBRL } from "../domain/money";
import { addToCart, change, itemCount, setQty, subtotal, total, validateDraft, type OrderDraft } from "../domain/order";
import type { OrderItem, Payment } from "../domain/types";
import { Field, Money } from "./ui";

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  priceCents: number;
  /** null = sem controle; 0 = esgotado */
  stock: number | null;
  thumb?: ReactNode;
}

interface Props {
  catalog: CatalogItem[];
  deliveryFeeCents: number;
  submitLabel: string;
  askPhone?: boolean;
  onSubmit: (draft: OrderDraft & { customerPhone?: string; notes?: string }) => Promise<string[] | void>;
}

/**
 * Formulário de pedido reaproveitado em dois lugares: no "Novo pedido" do
 * lojista e na vitrine pública do cliente.
 */
export function OrderForm({ catalog, deliveryFeeCents, submitLabel, askPhone, onSubmit }: Props) {
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todas");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<"retirada" | "entrega">("retirada");
  const [address, setAddress] = useState("");
  const [payment, setPayment] = useState<Payment>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const categories = useMemo(() => ["Todas", ...new Set(catalog.map((p) => p.category))], [catalog]);
  const term = search.trim().toLowerCase();
  const visible = catalog.filter((p) => (category === "Todas" || p.category === category) && (!term || p.name.toLowerCase().includes(term)));
  const qtyOf = (id: string) => cart.find((i) => i.productId === id)?.qty ?? 0;

  const changeForCents = payment === "dinheiro" && changeFor.trim() ? (parseBRL(changeFor) ?? undefined) : undefined;
  const draft: OrderDraft = { customerName, items: cart, fulfillment, address, deliveryFeeCents, payment, changeForCents };
  const troco = change(draft);

  const add = (p: CatalogItem) => {
    if (p.stock !== null && qtyOf(p.id) >= p.stock) return;
    setCart((c) => addToCart(c, p));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problems = validateDraft(draft);
    if (payment === "dinheiro" && changeFor.trim() && changeForCents === undefined) problems.push("Valor para troco inválido.");
    setErrors(problems);
    if (problems.length) return;
    setSending(true);
    try {
      const result = await onSubmit({ ...draft, customerPhone: customerPhone || undefined, notes: notes || undefined });
      if (result?.length) setErrors(result);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="pos">
      <section className="pos-catalog">
        <div className="toolbar">
          <input className="input search" placeholder="Buscar produto" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar produto" />
          <div className="chips">
            {categories.map((c) => (
              <button key={c} type="button" className={`chip ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        {visible.length === 0 && <p className="muted">Nenhum produto encontrado.</p>}
        <div className="product-grid">
          {visible.map((p) => {
            const q = qtyOf(p.id);
            const soldOut = p.stock === 0;
            const limit = p.stock !== null && q >= p.stock;
            return (
              <button key={p.id} type="button" className={`product-tile ${q ? "in-cart" : ""}`} disabled={soldOut || limit} onClick={() => add(p)} aria-label={`Adicionar ${p.name}`}>
                {p.thumb}
                <span className="tile-name">{p.name}</span>
                {p.description && <small className="muted tile-desc">{p.description}</small>}
                <span className="tile-foot">
                  <Money cents={p.priceCents} />
                  {soldOut ? <small className="tag-out">Esgotado</small> : p.stock !== null ? <small className="muted">{p.stock - q} disp.</small> : null}
                </span>
                {q > 0 && <span className="tile-qty">{q}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <form className={`pos-cart card ${cartOpen ? "open" : ""}`} onSubmit={submit} noValidate>
        <button type="button" className="cart-toggle" onClick={() => setCartOpen(!cartOpen)}>
          🛒 {itemCount(cart)} item(ns) · <Money cents={total(draft)} /> <span>{cartOpen ? "▾" : "▴"}</span>
        </button>
        <div className="cart-body">
          <h2>Pedido</h2>
          {cart.length === 0 ? (
            <p className="muted">Toque nos produtos para adicionar.</p>
          ) : (
            <ul className="cart-items">
              {cart.map((i) => {
                const p = catalog.find((x) => x.id === i.productId);
                const max = p?.stock ?? Infinity;
                return (
                  <li key={i.productId}>
                    <span className="grow">
                      {i.name}
                      <small className="muted">{formatBRL(i.priceCents)} cada</small>
                    </span>
                    <span className="stepper">
                      <button type="button" onClick={() => setCart((c) => setQty(c, i.productId, i.qty - 1))} aria-label={`Diminuir ${i.name}`}>
                        −
                      </button>
                      <span aria-label="quantidade">{i.qty}</span>
                      <button type="button" disabled={i.qty >= max} onClick={() => setCart((c) => setQty(c, i.productId, i.qty + 1))} aria-label={`Aumentar ${i.name}`}>
                        +
                      </button>
                    </span>
                    <Money cents={i.priceCents * i.qty} />
                  </li>
                );
              })}
            </ul>
          )}

          <Field label="Nome do cliente">
            <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" />
          </Field>
          {askPhone && (
            <Field label="WhatsApp do cliente (opcional)">
              <input className="input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} inputMode="tel" placeholder="(88) 99999-0000" />
            </Field>
          )}
          <div className="segmented" role="radiogroup" aria-label="Entrega ou retirada">
            {(["retirada", "entrega"] as const).map((f) => (
              <button key={f} type="button" role="radio" aria-checked={fulfillment === f} className={fulfillment === f ? "active" : ""} onClick={() => setFulfillment(f)}>
                {f === "retirada" ? "🏪 Retirada" : `🛵 Entrega${deliveryFeeCents ? ` (+${formatBRL(deliveryFeeCents)})` : ""}`}
              </button>
            ))}
          </div>
          {fulfillment === "entrega" && (
            <Field label="Endereço de entrega">
              <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
            </Field>
          )}
          <div className="segmented" role="radiogroup" aria-label="Forma de pagamento">
            {(
              [
                ["pix", "Pix"],
                ["dinheiro", "Dinheiro"],
                ["cartao", "Cartão"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={payment === v} className={payment === v ? "active" : ""} onClick={() => setPayment(v)}>
                {l}
              </button>
            ))}
          </div>
          {payment === "dinheiro" && (
            <Field label="Troco para (opcional)" hint={troco ? `Troco: ${formatBRL(troco)}` : undefined}>
              <input className="input" value={changeFor} onChange={(e) => setChangeFor(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" />
            </Field>
          )}
          <Field label="Observações (opcional)">
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: sem cebola" />
          </Field>

          <dl className="totals">
            <dt>Subtotal</dt>
            <dd>
              <Money cents={subtotal(cart)} />
            </dd>
            {fulfillment === "entrega" && (
              <>
                <dt>Entrega</dt>
                <dd>
                  <Money cents={deliveryFeeCents} />
                </dd>
              </>
            )}
            <dt className="total">Total</dt>
            <dd className="total">
              <Money cents={total(draft)} />
            </dd>
          </dl>

          {errors.length > 0 && (
            <ul className="errors" role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <button className="btn primary full" disabled={sending}>
            {sending ? "Salvando…" : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
