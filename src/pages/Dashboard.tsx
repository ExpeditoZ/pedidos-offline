import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link } from "react-router";
import { BarChart, Empty, Money, StatusBadge } from "../components/ui";
import { db } from "../data/db";
import { seedDemo } from "../data/seed";
import { formatBRL } from "../domain/money";
import { isOpen, itemCount, total } from "../domain/order";
import { startOfDay, summarize } from "../domain/stats";

const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });

export default function Dashboard() {
  const orders = useLiveQuery(() => db.orders.orderBy("createdAt").reverse().toArray(), []);
  const productCount = useLiveQuery(() => db.products.count(), [], 0);
  const lowStock = useLiveQuery(() => db.products.filter((p) => p.active && p.stock !== null && p.stock <= 3).toArray(), [], []);
  const [seeding, setSeeding] = useState(false);

  if (!orders) return null;
  const now = Date.now();
  const week = summarize(orders, now, 7);
  const today = week.byDay[week.byDay.length - 1];
  const open = orders.filter((o) => isOpen(o.status));

  if (orders.length === 0 && productCount === 0) {
    return (
      <div className="page">
        <h1>Bem-vindo ao Balcão 👋</h1>
        <Empty icon="🏪" title="Sua loja ainda está vazia">
          <p className="muted">Cadastre seus produtos e comece a anotar pedidos. Tudo fica salvo neste aparelho e funciona mesmo sem internet.</p>
          <div className="row center">
            <Link className="btn primary" to="/produtos">
              Cadastrar produtos
            </Link>
            <button
              className="btn"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                await seedDemo();
                setSeeding(false);
              }}
            >
              {seeding ? "Carregando…" : "Ver com dados de exemplo"}
            </button>
          </div>
        </Empty>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Painel</h1>
        <Link className="btn primary" to="/pedidos/novo">
          ➕ Novo pedido
        </Link>
      </div>

      <section className="kpis">
        <div className="kpi">
          <span>Vendas hoje</span>
          <strong>
            <Money cents={today.revenueCents} />
          </strong>
          <small className="muted">{today.orders} pedido(s)</small>
        </div>
        <div className="kpi">
          <span>Últimos 7 dias</span>
          <strong>
            <Money cents={week.revenueCents} />
          </strong>
          <small className="muted">{week.orders} pedido(s)</small>
        </div>
        <div className="kpi">
          <span>Ticket médio</span>
          <strong>
            <Money cents={week.averageTicketCents} />
          </strong>
          <small className="muted">7 dias</small>
        </div>
        <div className="kpi">
          <span>Em andamento</span>
          <strong>{open.length}</strong>
          <small className="muted">{week.cancelled} cancelado(s) na semana</small>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Vendas por dia</h2>
          <BarChart
            data={week.byDay.map((d) => ({
              label: d.day === startOfDay(now) ? "hoje" : WEEKDAY.format(d.day).replace(".", ""),
              value: d.revenueCents,
              title: `${new Date(d.day).toLocaleDateString("pt-BR")}: ${formatBRL(d.revenueCents)} em ${d.orders} pedido(s)`,
            }))}
          />
        </section>
        <section className="card">
          <h2>Mais vendidos (7 dias)</h2>
          {week.topProducts.length === 0 ? (
            <p className="muted">Nenhuma venda ainda.</p>
          ) : (
            <ol className="rank">
              {week.topProducts.map((p) => (
                <li key={p.name}>
                  <span>{p.name}</span>
                  <span className="muted">
                    {p.qty} un. · <Money cents={p.revenueCents} />
                  </span>
                </li>
              ))}
            </ol>
          )}
          {lowStock.length > 0 && (
            <div className="warn-box">
              <strong>Estoque baixo:</strong> {lowStock.map((p) => `${p.name} (${p.stock})`).join(", ")}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="page-head">
          <h2>Pedidos em andamento</h2>
          <Link to="/pedidos">Ver todos →</Link>
        </div>
        {open.length === 0 ? (
          <p className="muted">Nenhum pedido em andamento. 🎉</p>
        ) : (
          <ul className="order-list">
            {open.slice(0, 6).map((o) => (
              <li key={o.id}>
                <Link to={`/pedidos/${o.id}`} className="order-row">
                  <span className="order-num">#{o.number}</span>
                  <span className="grow">
                    <strong>{o.customerName}</strong>
                    <small className="muted">
                      {itemCount(o.items)} item(ns) · {o.fulfillment === "entrega" ? "Entrega" : "Retirada"} ·{" "}
                      {new Date(o.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </small>
                  </span>
                  <Money cents={total(o)} />
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
