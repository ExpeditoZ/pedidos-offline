import { NavLink, Route, Routes, useLocation } from "react-router";
import { useInstallPrompt, useOnline, useSettings } from "./lib/hooks";
import Dashboard from "./pages/Dashboard";
import NewOrder from "./pages/NewOrder";
import OrderDetail from "./pages/OrderDetail";
import Orders from "./pages/Orders";
import Products from "./pages/Products";
import SettingsPage from "./pages/Settings";
import Storefront from "./pages/Storefront";

const NAV = [
  { to: "/", label: "Painel", icon: "📊", end: true },
  { to: "/pedidos", label: "Pedidos", icon: "🧾", end: false },
  { to: "/pedidos/novo", label: "Novo pedido", icon: "➕", end: true },
  { to: "/produtos", label: "Produtos", icon: "📦", end: false },
  { to: "/config", label: "Loja", icon: "⚙️", end: false },
];

export default function App() {
  const { pathname } = useLocation();
  // A vitrine do cliente tem tela própria, sem o menu do lojista.
  if (pathname.startsWith("/v/")) {
    return (
      <Routes>
        <Route path="/v/:data" element={<Storefront />} />
      </Routes>
    );
  }
  return <Shell />;
}

function Shell() {
  const settings = useSettings();
  const online = useOnline();
  const install = useInstallPrompt();

  return (
    <div className="shell">
      <aside className="nav">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={36} height={36} />
          <div>
            <strong>Balcão</strong>
            <small title={settings.storeName}>{settings.storeName}</small>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${n.to === "/pedidos/novo" ? "nav-cta" : ""} ${isActive ? "active" : ""}`}>
              <span aria-hidden>{n.icon}</span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="nav-foot">
          <span className={`net ${online ? "on" : "off"}`}>{online ? "● Online" : "● Offline — tudo continua funcionando"}</span>
          {install && (
            <button className="btn small" onClick={install}>
              📲 Instalar app
            </button>
          )}
          <a className="muted small" href="https://github.com/ExpeditoZ/pedidos-offline" target="_blank" rel="noreferrer">
            Código no GitHub
          </a>
        </div>
      </aside>
      <main className="content">
        {!online && <div className="offline-bar">Você está offline. Pedidos e produtos continuam sendo salvos neste aparelho.</div>}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/pedidos" element={<Orders />} />
          <Route path="/pedidos/novo" element={<NewOrder />} />
          <Route path="/pedidos/:id" element={<OrderDetail />} />
          <Route path="/produtos" element={<Products />} />
          <Route path="/config" element={<SettingsPage />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </main>
    </div>
  );
}
