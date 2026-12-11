import { Link, useNavigate } from "react-router";
import { OrderForm } from "../components/OrderForm";
import { Empty, ProductThumb } from "../components/ui";
import { createOrder, OrderError } from "../data/db";
import { useProducts, useSettings } from "../lib/hooks";

export default function NewOrder() {
  const products = useProducts();
  const settings = useSettings();
  const navigate = useNavigate();
  if (!products) return null;
  const active = products.filter((p) => p.active);

  return (
    <div className="page wide">
      <h1>Novo pedido</h1>
      {active.length === 0 ? (
        <Empty icon="📦" title="Nenhum produto ativo">
          <Link className="btn primary" to="/produtos">
            Cadastrar produtos
          </Link>
        </Empty>
      ) : (
        <OrderForm
          catalog={active.map((p) => ({ ...p, thumb: <ProductThumb product={p} size={56} /> }))}
          deliveryFeeCents={settings.deliveryFeeCents}
          submitLabel="Salvar pedido"
          askPhone
          onSubmit={async (draft) => {
            try {
              const order = await createOrder(draft);
              navigate(`/pedidos/${order.id}`, { state: { created: true } });
            } catch (e) {
              if (e instanceof OrderError) return e.problems;
              throw e;
            }
          }}
        />
      )}
    </div>
  );
}
