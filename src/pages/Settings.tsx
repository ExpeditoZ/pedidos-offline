import { useEffect, useState, type FormEvent } from "react";
import { Field } from "../components/ui";
import { clearAll, db, exportBackup, getSettings, importBackup, saveSettings } from "../data/db";
import { seedDemo } from "../data/seed";
import { formatBRL, parseBRL } from "../domain/money";
import { encodeCatalog, toShared } from "../domain/share";
import { normalizePhone } from "../domain/whatsapp";
import { useSettings } from "../lib/hooks";

export default function SettingsPage() {
  const current = useSettings();
  const [form, setForm] = useState(current);
  const [fee, setFee] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    getSettings().then((s) => {
      setForm(s);
      setFee(s.deliveryFeeCents ? formatBRL(s.deliveryFeeCents).replace("R$ ", "") : "");
    });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    const deliveryFeeCents = fee.trim() ? parseBRL(fee) : 0;
    if (!form.storeName.trim()) return setMsg({ kind: "err", text: "Informe o nome da loja." });
    if (form.whatsapp && !normalizePhone(form.whatsapp)) return setMsg({ kind: "err", text: "WhatsApp inválido. Use DDD + número, ex.: (88) 99999-0000." });
    if (deliveryFeeCents === null) return setMsg({ kind: "err", text: "Taxa de entrega inválida." });
    await saveSettings({ ...form, storeName: form.storeName.trim(), deliveryFeeCents });
    setMsg({ kind: "ok", text: "Dados da loja salvos." });
  }

  async function makeLink() {
    const s = await getSettings();
    if (!normalizePhone(s.whatsapp)) return setMsg({ kind: "err", text: "Salve um WhatsApp válido antes de gerar a vitrine: é para ele que os pedidos vão." });
    const data = await encodeCatalog(toShared(s, await db.products.toArray()));
    const url = `${location.origin}${location.pathname}#/v/${data}`;
    setShareUrl(url);
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setMsg({ kind: "ok", text: "Link da vitrine gerado e copiado!" });
  }

  async function download() {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `balcao-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function restore(file: File) {
    if (!confirm("Restaurar o backup vai SUBSTITUIR todos os dados atuais deste aparelho. Continuar?")) return;
    try {
      await importBackup(JSON.parse(await file.text()));
      const s = await getSettings();
      setForm(s);
      setMsg({ kind: "ok", text: "Backup restaurado." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Não foi possível ler o arquivo." });
    }
  }

  return (
    <div className="page narrow">
      <h1>Minha loja</h1>
      {msg && <div className={msg.kind === "ok" ? "success-box" : "errors"}>{msg.text}</div>}

      <form className="card stack" onSubmit={save}>
        <h2>Dados da loja</h2>
        <Field label="Nome da loja">
          <input className="input" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} />
        </Field>
        <div className="row">
          <Field label="WhatsApp da loja" hint="Os pedidos da vitrine chegam aqui">
            <input className="input" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} inputMode="tel" placeholder="(88) 99999-0000" />
          </Field>
          <Field label="Taxa de entrega (R$)">
            <input className="input" value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" placeholder="0,00" />
          </Field>
        </div>
        <Field label="Chave Pix (opcional)" hint="Aparece na mensagem quando o cliente escolhe Pix">
          <input className="input" value={form.pixKey ?? ""} onChange={(e) => setForm({ ...form, pixKey: e.target.value || undefined })} />
        </Field>
        <Field label="Endereço para retirada (opcional)">
          <input className="input" value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value || undefined })} />
        </Field>
        <button className="btn primary">Salvar</button>
      </form>

      <section className="card stack">
        <h2>🔗 Vitrine para clientes</h2>
        <p className="muted">
          Gere um link com o seu catálogo e mande no WhatsApp ou no Instagram. O cliente escolhe os produtos e o pedido chega no seu WhatsApp. Não
          precisa de servidor: o catálogo vai dentro do próprio link. Gere de novo sempre que mudar preços ou produtos.
        </p>
        <button className="btn" onClick={makeLink}>
          Gerar link da vitrine
        </button>
        {shareUrl && (
          <div className="share">
            <input className="input" readOnly value={shareUrl} onFocus={(e) => e.target.select()} aria-label="Link da vitrine" />
            <a className="btn small" href={shareUrl} target="_blank" rel="noreferrer">
              Abrir
            </a>
            <small className="muted">{shareUrl.length.toLocaleString("pt-BR")} caracteres</small>
          </div>
        )}
      </section>

      <section className="card stack">
        <h2>💾 Backup</h2>
        <p className="muted">Seus dados ficam só neste aparelho. Faça backup para trocar de celular ou não perder nada se limpar o navegador.</p>
        <div className="row">
          <button className="btn" onClick={download}>
            Baixar backup (.json)
          </button>
          <label className="btn">
            Restaurar backup
            <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
          </label>
        </div>
      </section>

      <section className="card stack">
        <h2>Dados de exemplo</h2>
        <div className="row">
          <button
            className="btn"
            onClick={async () => {
              if (confirm("Substituir tudo por dados de exemplo?")) {
                await seedDemo();
                setForm(await getSettings());
                setMsg({ kind: "ok", text: "Dados de exemplo carregados." });
              }
            }}
          >
            Carregar exemplo
          </button>
          <button
            className="btn danger"
            onClick={async () => {
              if (confirm("Apagar TODOS os produtos, pedidos e configurações deste aparelho? Isso não pode ser desfeito.")) {
                await clearAll();
                setForm(await getSettings());
                setMsg({ kind: "ok", text: "Tudo apagado." });
              }
            }}
          >
            Apagar tudo
          </button>
        </div>
      </section>
    </div>
  );
}
