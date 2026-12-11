import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { OrderForm } from "../components/OrderForm";
import { Empty, ProductThumb } from "../components/ui";
import { decodeCatalog, type SharedCatalog } from "../domain/share";
import { orderMessage, waLink } from "../domain/whatsapp";

/** Vitrine pública: o catálogo vem do próprio link, e o pedido sai pelo WhatsApp da loja. */
export default function Storefront() {
  const { data } = useParams();
  const [catalog, setCatalog] = useState<SharedCatalog | null>(null);
  const [error, setError] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    decodeCatalog(data ?? "")
      .then((c) => {
        setCatalog(c);
        document.title = `${c.s.storeName} — pedidos pelo WhatsApp`;
      })
      .catch(() => setError(true));
  }, [data]);

  if (error)
    return (
      <div className="store">
        <Empty icon="🔗" title="Link de vitrine inválido">
          <p className="muted">Peça um novo link para a loja.</p>
        </Empty>
      </div>
    );
  if (!catalog) return null;
  const s = catalog.s;

  return (
    <div className="store">
      <header className="store-head">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={44} height={44} />
        <div>
          <h1>{s.storeName}</h1>
          <p className="muted small">
            Escolha os produtos e envie o pedido pelo WhatsApp{s.address ? ` · Retirada: ${s.address}` : ""}
          </p>
        </div>
      </header>
      {sent && <div className="success-box">Pedido aberto no WhatsApp! É só enviar a mensagem para a loja. 😊</div>}
      <OrderForm
        catalog={catalog.p.map((p) => ({
          id: p.i,
          name: p.n,
          category: p.c,
          description: p.d,
          priceCents: p.pr,
          stock: p.out ? 0 : null,
          thumb: <ProductThumb product={{ name: p.n, category: p.c }} size={56} />,
        }))}
        deliveryFeeCents={s.deliveryFeeCents}
        submitLabel="Enviar pedido pelo WhatsApp"
        onSubmit={async (draft) => {
          const link = waLink(s.whatsapp, orderMessage(draft, s));
          if (!link) return ["Esta loja não tem um WhatsApp válido cadastrado."];
          window.open(link, "_blank", "noopener");
          setSent(true);
        }}
      />
      <footer className="store-foot muted small">
        Vitrine feita com o <a href="https://expeditoz.github.io/pedidos-offline/">Balcão</a> — grátis e sem servidor.
      </footer>
    </div>
  );
}
