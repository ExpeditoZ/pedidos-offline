import { useEffect, type ReactNode } from "react";
import { formatBRL } from "../domain/money";
import { STATUS_LABEL } from "../domain/order";
import type { Product, Status } from "../domain/types";
import { useBlobUrl } from "../lib/hooks";

export const Money = ({ cents }: { cents: number }) => <span className="money">{formatBRL(cents)}</span>;

export const StatusBadge = ({ status }: { status: Status }) => <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;

const EMOJI: Record<string, string> = { bolos: "🎂", salgados: "🥟", doces: "🍬", bebidas: "🥤", lanches: "🥪", pizzas: "🍕" };

export function ProductThumb({ product, size = 48 }: { product: Pick<Product, "name" | "category" | "image">; size?: number }) {
  const url = useBlobUrl(product.image);
  const style = { width: size, height: size, fontSize: size * 0.5 };
  if (url) return <img className="thumb" src={url} alt="" style={style} />;
  return (
    <span className="thumb thumb-emoji" style={style} aria-hidden>
      {EMOJI[product.category.toLowerCase()] ?? product.name.charAt(0).toUpperCase()}
    </span>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

/** Gráfico de barras simples, feito só com HTML e CSS (sem biblioteca). */
export function BarChart({ data }: { data: { label: string; value: number; title: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="chart" role="img" aria-label={data.map((d) => d.title).join("; ")}>
      {data.map((d, i) => (
        <div className="bar-col" key={i} title={d.title}>
          <div className="bar-track">
            <div className="bar" style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }} />
          </div>
          <span>{d.label}</span>
        </div>
      ))}
    </div>
  );
}
