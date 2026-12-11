// Gera as capturas de tela do README (precisa do preview rodando: npx vite preview --port 4175)
import { chromium, devices } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:4175/pedidos-offline/";
const browser = await chromium.launch();

const desk = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "pt-BR", timezoneId: "America/Fortaleza" });
await desk.goto(BASE);
await desk.getByRole("button", { name: "Ver com dados de exemplo" }).click();
await desk.getByRole("heading", { name: "Painel" }).waitFor();
await desk.waitForTimeout(600);
await desk.screenshot({ path: "docs/painel.png" });
await desk.goto(BASE + "#/pedidos/novo");
for (const n of ["Bolo de cenoura com chocolate", "Coxinha de frango", "Coxinha de frango", "Suco de cajá 500 ml"]) await desk.getByRole("button", { name: `Adicionar ${n}` }).click();
await desk.getByLabel("Nome do cliente").fill("Maria Eduarda");
await desk.evaluate(() => window.scrollTo(0, 0));
await desk.screenshot({ path: "docs/novo-pedido.png" });
await desk.goto(BASE + "#/config");
await desk.getByRole("button", { name: "Gerar link da vitrine" }).click();
const link = await desk.getByLabel("Link da vitrine").inputValue();

const phone = await browser.newPage({ ...devices["Pixel 7"], locale: "pt-BR" });
await phone.goto(link);
await phone.getByRole("heading", { name: /Doceria/ }).waitFor();
await phone.getByRole("button", { name: "Adicionar Brigadeiro gourmet" }).click();
await phone.getByRole("button", { name: "Adicionar Pudim de leite (fatia)" }).click();
await phone.evaluate(() => window.scrollTo(0, 0));
await phone.screenshot({ path: "docs/vitrine-celular.png" });
await phone.locator(".cart-toggle").click();
await phone.getByLabel("Nome do cliente").fill("Ana Clara");
await phone.screenshot({ path: "docs/carrinho-celular.png" });
await browser.close();
console.log("capturas geradas");
