import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Empty, Money, StatusBadge } from "../components/ui";
import { db, OrderError, setStatus } from "../data/db";
import { formatBRL } from "../domain/money";
import { STATUS_LABEL, change, nextStatuses, subtotal, total } from "../domain/order";
import type { Status } from "../domain/types";
import { orderMessage, waLink } from "../domain/whatsapp";
import { useSettings } from "../lib/hooks";

const ACTION: Partial<Record<Status, string>> = { preparando: "Começar a preparar", pronto: "Marcar como pronto", entregue: "Marcar como entregue" };
const PAY = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão" };

export default function OrderDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const order = useLiveQuery(() => db.orders.get(id!), [id], null);
  const settings = useSettings();
  const [error, setError] = useState<string | null>(null);

  if (order === null) return null;
  if (!order)
    return (
      <div className="page">
        <Empty icon="🔍" title="Pedido não encontrado">
          <Link to="/pedidos">Voltar para pedidos</Link>
        </Empty>
      </div>
    );

  const go = async (to: Status) => {
    if (to === "cancelado" && !confirm(`Cancelar o pedido #${order.number}? O estoque dos itens será devolvido.`)) return;
    try {
      setError(null);
      await setStatus(order.id, to);
    } catch (e) {
      setError(e instanceof OrderError ? e.message : String(e));
    }
  };

  const msg = orderMessage(order, settings);
  const toCustomer = order.customerPhone ? waLink(order.customerPhone, `Olá, ${order.customerName}! Seu pedido está *${STATUS_LABEL[order.status].toLowerCase()}*.\n\n${msg}`) : null;
  const next = nextStatuses(order.status);

  return (
    <div className="page">
      {state?.created && <div className="success-box">Pedido #{order.number} salvo! O estoque já foi atualizado.</div>}
      <div className="page-head">
        <div>
          <Link to="/pedidos" className="muted small">
            ← Pedidos
          </Link>
          <h1>
            Pedido #{order.number} <StatusBadge status={order.status} />
          </h1>
        </div>
        <div className="row">
          {toCustomer && (
            <a className="btn" href={toCustomer} target="_blank" rel="noreferrer">
              💬 Avisar cliente
            </a>
          )}
          <button className="btn" onClick={() => window.print()}>
            🖨️ Imprimir
          </button>
        </div>
      </div>

      {error && <div className="errors">{error}</div>}

      <div className="grid-2">
        <section className="card receipt">
          <h2>{order.customerName}</h2>
          <p className="muted small">
            {new Date(order.createdAt).toLocaleString("pt-BR")} · {order.fulfillment === "entrega" ? `Entrega: ${order.address}` : "Retirada na loja"}
            {order.customerPhone && ` · ${order.customerPhone}`}
          </p>
          <ul className="cart-items">
            {order.items.map((i) => (
              <li key={i.productId}>
                <span className="grow">
                  {i.qty}x {i.name}
                  <small className="muted">{formatBRL(i.priceCents)} cada</small>
                </span>
                <Money cents={i.priceCents * i.qty} />
              </li>
            ))}
          </ul>
          <dl className="totals">
            <dt>Subtotal</dt>
            <dd>
              <Money cents={subtotal(order.items)} />
            </dd>
            {order.fulfillment === "entrega" && (
              <>
                <dt>Entrega</dt>
                <dd>
                  <Money cents={order.deliveryFeeCents} />
                </dd>
              </>
            )}
            <dt className="total">Total</dt>
            <dd className="total">
              <Money cents={total(order)} />
            </dd>
            <dt>Pagamento</dt>
            <dd>
              {PAY[order.payment]}
              {order.changeForCents ? ` · troco p/ ${formatBRL(order.changeForCents)} (${formatBRL(change(order))})` : ""}
            </dd>
          </dl>
          {order.notes && <p className="note">📝 {order.notes}</p>}
        </section>

        <section className="card no-print">
          <h2>Andamento</h2>
          <ol className="timeline">
            {order.history.map((h, i) => (
              <li key={i}>
                <StatusBadge status={h.status} />
                <span className="muted small">{new Date(h.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ol>
          {next.length > 0 ? (
            <div className="stack">
              {next
                .filter((s) => s !== "cancelado")
                .map((s) => (
                  <button key={s} className="btn primary full" onClick={() => go(s)}>
                    {ACTION[s]}
                  </button>
                ))}
              <button className="btn danger full" onClick={() => go("cancelado")}>
                Cancelar pedido
              </button>
            </div>
          ) : (
            <p className="muted">Pedido finalizado.</p>
          )}
          <details className="msg-preview">
            <summary>Mensagem do pedido (WhatsApp)</summary>
            <pre>{msg}</pre>
            <button className="btn small" onClick={() => navigator.clipboard?.writeText(msg)}>
              Copiar texto
            </button>
          </details>
        </section>
      </div>
    </div>
  );
}
