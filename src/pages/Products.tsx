import { useState, type FormEvent } from "react";
import { Empty, Field, Modal, Money, ProductThumb } from "../components/ui";
import { deleteProduct, saveProduct } from "../data/db";
import { formatBRL, parseBRL } from "../domain/money";
import type { Product } from "../domain/types";
import { useProducts } from "../lib/hooks";
import { resizeImage } from "../lib/image";

export default function Products() {
  const products = useProducts();
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [q, setQ] = useState("");
  if (!products) return null;

  const term = q.trim().toLowerCase();
  const list = products.filter((p) => !term || p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term));
  const categories = [...new Set(products.map((p) => p.category))].sort();

  return (
    <div className="page">
      <div className="page-head">
        <h1>Produtos</h1>
        <button className="btn primary" onClick={() => setEditing("new")}>
          ➕ Novo produto
        </button>
      </div>
      {products.length > 0 && (
        <input className="input search" placeholder="Buscar produto ou categoria" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar produto" />
      )}
      {products.length === 0 ? (
        <Empty icon="📦" title="Nenhum produto cadastrado">
          <p className="muted">Cadastre o que você vende: nome, preço, categoria e, se quiser, estoque e foto.</p>
        </Empty>
      ) : (
        <div className="table card">
          {list.map((p) => (
            <button key={p.id} className={`product-row ${p.active ? "" : "inactive"}`} onClick={() => setEditing(p)}>
              <ProductThumb product={p} />
              <span className="grow">
                <strong>{p.name}</strong>
                <small className="muted">
                  {p.category}
                  {!p.active && " · oculto"}
                </small>
              </span>
              <span className={`stock ${p.stock === 0 ? "out" : p.stock !== null && p.stock <= 3 ? "low" : ""}`}>
                {p.stock === null ? "—" : p.stock === 0 ? "Esgotado" : `${p.stock} em estoque`}
              </span>
              <Money cents={p.priceCents} />
            </button>
          ))}
        </div>
      )}
      {editing && <ProductForm product={editing === "new" ? null : editing} categories={categories} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ProductForm({ product, categories, onClose }: { product: Product | null; categories: string[]; onClose: () => void }) {
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? categories[0] ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? formatBRL(product.priceCents).replace("R$ ", "") : "");
  const [trackStock, setTrackStock] = useState(product ? product.stock !== null : true);
  const [stock, setStock] = useState(String(product?.stock ?? 10));
  const [active, setActive] = useState(product?.active ?? true);
  const [image, setImage] = useState<Blob | undefined>(product?.image);
  const [errors, setErrors] = useState<string[]>([]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const priceCents = parseBRL(price);
    const stockN = Number(stock);
    const errs: string[] = [];
    if (!name.trim()) errs.push("Informe o nome.");
    if (!category.trim()) errs.push("Informe a categoria.");
    if (priceCents === null || priceCents <= 0) errs.push("Preço inválido. Exemplo: 12,50");
    if (trackStock && (!Number.isInteger(stockN) || stockN < 0)) errs.push("Estoque deve ser um número inteiro (0 ou mais).");
    setErrors(errs);
    if (errs.length) return;
    await saveProduct({
      ...(product ?? {}),
      name: name.trim(),
      category: category.trim(),
      description: description.trim() || undefined,
      priceCents: priceCents!,
      stock: trackStock ? stockN : null,
      active,
      image,
    });
    onClose();
  }

  return (
    <Modal title={product ? "Editar produto" : "Novo produto"} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="row">
          <ProductThumb product={{ name: name || "?", category, image }} size={72} />
          <div className="stack">
            <label className="btn small">
              📷 {image ? "Trocar foto" : "Adicionar foto"}
              <input type="file" accept="image/*" hidden onChange={async (e) => e.target.files?.[0] && setImage(await resizeImage(e.target.files[0]))} />
            </label>
            {image && (
              <button type="button" className="btn small ghost" onClick={() => setImage(undefined)}>
                Remover foto
              </button>
            )}
          </div>
        </div>
        <Field label="Nome">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <div className="row">
          <Field label="Categoria">
            <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} list="categorias" placeholder="Ex.: Bolos" />
            <datalist id="categorias">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Preço (R$)">
            <input className="input" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0,00" />
          </Field>
        </div>
        <Field label="Descrição (opcional)">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} /> Controlar estoque
        </label>
        {trackStock && (
          <Field label="Quantidade em estoque">
            <input className="input" value={stock} onChange={(e) => setStock(e.target.value)} inputMode="numeric" />
          </Field>
        )}
        <label className="check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visível no catálogo e na vitrine
        </label>
        {errors.length > 0 && (
          <ul className="errors" role="alert">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="row between">
          {product ? (
            <button
              type="button"
              className="btn danger"
              onClick={async () => {
                if (confirm(`Excluir "${product.name}"? Os pedidos antigos continuam com o nome e o preço registrados.`)) {
                  await deleteProduct(product.id);
                  onClose();
                }
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button className="btn primary">Salvar</button>
        </div>
      </form>
    </Modal>
  );
}
