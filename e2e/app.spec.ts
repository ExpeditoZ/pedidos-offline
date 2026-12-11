import { expect, test, type Page } from "@playwright/test";

async function loadDemo(page: Page) {
  await page.goto("./");
  await page.getByRole("button", { name: "Ver com dados de exemplo" }).click();
  await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
}

/** No celular o carrinho fica recolhido numa barra inferior. */
async function openCart(page: Page) {
  const toggle = page.locator(".cart-toggle");
  if (await toggle.isVisible()) await toggle.click();
}

const stockOf = async (page: Page, name: string) => {
  await page.goto("./#/produtos");
  return page.locator(".product-row", { hasText: name }).locator(".stock").innerText();
};

test("cadastra um produto do zero", async ({ page }) => {
  await page.goto("./#/produtos");
  await page.getByRole("button", { name: "Novo produto" }).click();
  await page.getByLabel("Nome").fill("Cuscuz recheado");
  await page.getByLabel("Categoria").fill("Lanches");
  await page.getByLabel("Preço (R$)").fill("abc");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("alert")).toContainText("Preço inválido");
  await page.getByLabel("Preço (R$)").fill("12,50");
  await page.getByLabel("Quantidade em estoque").fill("8");
  await page.getByRole("button", { name: "Salvar" }).click();
  const row = page.locator(".product-row", { hasText: "Cuscuz recheado" });
  await expect(row).toContainText("R$ 12,50");
  await expect(row).toContainText("8 em estoque");
});

test("registra um pedido, baixa o estoque e devolve ao cancelar", async ({ page }) => {
  await loadDemo(page);
  expect(await stockOf(page, "Bolo de milho")).toBe("4 em estoque");

  await page.goto("./#/pedidos/novo");
  await page.getByRole("button", { name: "Adicionar Bolo de milho" }).click();
  await page.getByRole("button", { name: "Adicionar Bolo de milho" }).click();
  await openCart(page);
  await page.getByRole("button", { name: "Salvar pedido" }).click();
  await expect(page.getByRole("alert")).toContainText("Informe o nome do cliente.");

  await page.getByLabel("Nome do cliente").fill("Teste Playwright");
  await page.getByRole("radio", { name: /Entrega/ }).click();
  await page.getByLabel("Endereço de entrega").fill("Rua do Teste, 1");
  await expect(page.locator(".totals .total").last()).toHaveText("R$ 81,00"); // 2 x 38 + 5 de entrega
  await page.getByRole("button", { name: "Salvar pedido" }).click();

  await expect(page.getByText(/Pedido #\d+ salvo!/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Teste Playwright" })).toBeVisible();
  const orderUrl = page.url();
  expect(await stockOf(page, "Bolo de milho")).toBe("2 em estoque");

  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Começar a preparar" }).click();
  await expect(page.locator("h1 .status")).toHaveText("Preparando");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(page.locator("h1 .status")).toHaveText("Cancelado");
  expect(await stockOf(page, "Bolo de milho")).toBe("4 em estoque");
});

test("não deixa vender mais do que o estoque", async ({ page }) => {
  await loadDemo(page);
  await page.goto("./#/pedidos/novo");
  const tile = page.getByRole("button", { name: "Adicionar Bolo de milho" });
  for (let i = 0; i < 4; i++) await tile.click();
  await expect(tile).toBeDisabled();
  await expect(page.getByRole("button", { name: "Adicionar Cocada de forno" })).toBeDisabled();
});

test("vitrine por link envia o pedido para o WhatsApp da loja", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await loadDemo(page);
  await page.goto("./#/config");
  await page.getByRole("button", { name: "Gerar link da vitrine" }).click();
  const link = await page.getByLabel("Link da vitrine").inputValue();
  expect(link).toContain("#/v/");

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Doceria Flor de Sal (exemplo)" })).toBeVisible();
  await expect(page.locator(".nav")).toHaveCount(0); // cliente não vê o menu do lojista

  await page.evaluate(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = (url) => {
      (window as unknown as { opened: string[] }).opened.push(String(url));
      return null;
    };
  });
  await page.getByRole("button", { name: "Adicionar Coxinha de frango" }).click();
  await page.getByRole("button", { name: "Adicionar Coxinha de frango" }).click();
  await openCart(page);
  await page.getByLabel("Nome do cliente").fill("Cliente da Vitrine");
  await page.getByRole("button", { name: "Enviar pedido pelo WhatsApp" }).click();
  await expect(page.getByText("Pedido aberto no WhatsApp!")).toBeVisible();

  const [url] = await page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  expect(url).toContain("https://wa.me/5588999990000?text=");
  const text = decodeURIComponent(url.split("text=")[1]);
  expect(text).toContain("2x Coxinha de frango — R$ 14,00");
  expect(text).toContain("Cliente: Cliente da Vitrine");
});

test("link de vitrine corrompido mostra aviso", async ({ page }) => {
  await page.goto("./#/v/isso-nao-e-um-catalogo");
  await expect(page.getByText("Link de vitrine inválido")).toBeVisible();
});

test("continua funcionando sem internet (PWA)", async ({ page, context }) => {
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // agora o service worker controla a página e guarda os arquivos
  await expect(page.getByRole("heading", { name: /Bem-vindo|Painel/ })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Bem-vindo|Painel/ })).toBeVisible();
  await page.goto("./#/produtos");
  await page.getByRole("button", { name: "Novo produto" }).click();
  await page.getByLabel("Nome").fill("Feito offline");
  await page.getByLabel("Categoria").fill("Teste");
  await page.getByLabel("Preço (R$)").fill("5");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator(".product-row", { hasText: "Feito offline" })).toBeVisible();
  await context.setOffline(false);
});
