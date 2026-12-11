import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link } from "react-router";
import { Empty, Money, StatusBadge } from "../components/ui";
import { db } from "../data/db";
import { STATUS_LABEL, isOpen, itemCount, total } from "../domain/order";
import type { Status } from "../domain/types";

type Filter = "abertos" | Status | "todos";
const FILTERS: Filter[] = ["abertos", "novo", "preparando", "pronto", "entregue", "cancelado", "todos"];
const label = (f: Filter) => (f === "abertos" ? "Em andamento" : f === "todos" ? "Todos" : STATUS_LABEL[f]);

export default function Orders() {
  const orders = useLiveQuery(() => db.orders.orderBy("createdAt").reverse().toArray(), []);
  const [filter, setFilter] = useState<Filter>("abertos");
  const [q, setQ] = useState("");
  if (!orders) return null;

  const term = q.trim().toLowerCase();
  const list = orders.filter(
    (o) =>
      (filter === "todos" || (filter === "abertos" ? isOpen(o.status) : o.status === filter)) &&
      (!term || o.customerName.toLowerCase().includes(term) || String(o.number) === term.replace("#", "")),
  );
  const count = (f: Filter) => orders.filter((o) => f === "todos" || (f === "abertos" ? isOpen(o.status) : o.status === f)).length;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Pedidos</h1>
        <Link className="btn primary" to="/pedidos/novo">
          ➕ Novo pedido
        </Link>
      </div>
      <div className="toolbar">
        <div className="chips" role="tablist">
          {FILTERS.map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
              {label(f)} <span className="chip-count">{count(f)}</span>
            </button>
          ))}
        </div>
        <input className="input search" placeholder="Buscar por cliente ou nº" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pedido" />
      </div>
      {list.length === 0 ? (
        <Empty icon="🧾" title="Nenhum pedido aqui">
          <p className="muted">Troque o filtro ou registre um novo pedido.</p>
        </Empty>
      ) : (
        <ul className="order-list card">
          {list.map((o) => (
            <li key={o.id}>
              <Link to={`/pedidos/${o.id}`} className="order-row">
                <span className="order-num">#{o.number}</span>
                <span className="grow">
                  <strong>{o.customerName}</strong>
                  <small className="muted">
                    {itemCount(o.items)} item(ns) · {o.fulfillment === "entrega" ? "Entrega" : "Retirada"} ·{" "}
                    {new Date(o.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </small>
                </span>
                <Money cents={total(o)} />
                <StatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
