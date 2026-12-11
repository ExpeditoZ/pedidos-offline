# 🛍️ Balcão — pedidos offline para pequenos lojistas

**Catálogo, pedidos, estoque e vendas para a doceria, a lanchonete ou a loja do bairro.**
Funciona **sem internet**, instala no celular como um app e manda pedidos pelo **WhatsApp**. Sem servidor, sem cadastro e sem mensalidade.

👉 **Demo:** https://expeditoz.github.io/pedidos-offline/ (clique em *Ver com dados de exemplo*)

![Testes e deploy](https://github.com/ExpeditoZ/pedidos-offline/actions/workflows/deploy.yml/badge.svg)

| Painel | Novo pedido | Vitrine do cliente (celular) |
|---|---|---|
| ![Painel com vendas da semana](docs/painel.png) | ![Tela de novo pedido](docs/novo-pedido.png) | ![Vitrine aberta pelo link no celular](docs/carrinho-celular.png) |

---

## Por que fiz este projeto

Pequenos lojistas costumam anotar pedidos no papel ou no próprio WhatsApp e perdem o controle de estoque e de quanto venderam na semana. Os sistemas prontos cobram mensalidade e dependem de internet estável. Eu quis mostrar que dá para entregar um app útil de verdade **sem backend**: os dados ficam no aparelho (local-first), o app funciona offline e o canal de venda é o WhatsApp, que o lojista já usa.

## O que ele faz

- **Produtos**: nome, categoria, preço, foto (reduzida automaticamente) e controle de estoque opcional.
- **Novo pedido (PDV)**: toque nos produtos, ajuste quantidades, escolha retirada ou entrega, Pix, dinheiro (com cálculo de troco) ou cartão.
- **Estoque de verdade**: o pedido baixa o estoque; cancelar devolve. Não deixa vender mais do que existe.
- **Andamento**: novo → preparando → pronto → entregue (ou cancelado), com histórico de horários, botão para avisar o cliente no WhatsApp e comprovante para imprimir.
- **Painel**: vendas de hoje e da semana, ticket médio, gráfico por dia, mais vendidos e alerta de estoque baixo.
- **Vitrine por link, sem servidor**: o lojista gera um link com o catálogo e manda para os clientes. O cliente monta o pedido e ele chega pronto no WhatsApp da loja.
- **Offline e instalável (PWA)**: depois do primeiro acesso, abre e funciona sem internet.
- **Backup**: exporta e importa tudo em um arquivo `.json` (inclusive as fotos).

## Decisões técnicas

| Decisão | Por quê |
|---|---|
| **Local-first com IndexedDB (Dexie)** | O banco fica no aparelho: zero custo, zero latência e funciona offline. As telas usam `useLiveQuery` e se atualizam sozinhas quando os dados mudam. |
| **Transações** em pedido e cancelamento | Validar estoque, baixar quantidades e gerar o número do pedido acontece “tudo ou nada”. Se faltar estoque de um item, nada é gravado. |
| **Dinheiro em centavos (inteiros)** | Evita erros de ponto flutuante (0,1 + 0,2 ≠ 0,3). |
| **Cópia de nome e preço no item do pedido** | Mudar o preço de um produto não altera pedidos antigos. |
| **Vitrine dentro do link** | O catálogo é serializado, compactado com `CompressionStream` (deflate) e codificado em base64url no próprio link (`#/v/...`). Compartilhar sem precisar de backend. |
| **Service worker escrito à mão** | Cache-first para os arquivos com hash do build e network-first para a página, com fallback offline. Simples de entender e sem dependências. |
| **Regras de negócio puras** (`src/domain`) | Carrinho, totais, troco, fluxo de status, estoque e mensagem do WhatsApp são funções sem React, fáceis de testar. |
| **HashRouter** | Rotas funcionam no GitHub Pages sem configuração de servidor. |

## Alternativas que descartei

| Alternativa | Por que não usei |
|---|---|
| Backend com Firebase ou Supabase | Exige internet para funcionar, cadastro e, com o crescimento, custo. Para uma loja só, os dados no próprio aparelho bastam. |
| `localStorage` | Limite de ~5 MB (as fotos estouram), só guarda texto e não tem transações nem índices. O IndexedDB com Dexie resolve os três. |
| Workbox para o service worker | Funciona, mas esconde as regras de cache. Escrevi à mão para controlar exatamente o que é cache-first e o que é network-first. |
| Encurtador ou servidor para a vitrine | Precisaria de backend. O catálogo vai compactado dentro do próprio link. |
| `BrowserRouter` | No GitHub Pages, recarregar uma rota interna dá 404, porque não há servidor para redirecionar. O `HashRouter` evita isso. |

## Problemas que enfrentei e como resolvi

- **Os dados de exemplo apareciam pela metade.** A carga da loja de exemplo grava produtos, pedidos e configurações em sequência, e as telas, que reagem sozinhas a mudanças no banco, mostravam estados intermediários. Coloquei a carga inteira numa **única transação**: a tela recebe tudo de uma vez e, se algo falhar, nada fica pela metade.
- **Garantir que o estoque nunca fique negativo.** Validar o estoque, baixar as quantidades e gerar o número do pedido acontecem na mesma transação do IndexedDB. Se um item não tiver estoque suficiente, nada é gravado. O cancelamento devolve as quantidades da mesma forma.
- **O link da vitrine ficava grande demais.** O catálogo em JSON vira um link enorme. Compactei com `CompressionStream` (deflate) e codifiquei em base64url, e deixei as fotos de fora, para o link continuar compartilhável.
- **Testar o modo offline de verdade.** O navegador embutido que eu usava para desenvolver não registra service worker em sites remotos. Validei com o Playwright num Chromium real: o teste de ponta a ponta derruba a rede (`setOffline`), recarrega o app e cadastra um produto sem internet. Também conferi o site publicado do mesmo jeito.

## Testes

- **29 testes unitários e de banco** (Vitest + `fake-indexeddb`): dinheiro, carrinho, troco, estoque, fluxo de status, mensagem e link do WhatsApp, codificação da vitrine, resumo de vendas, transações, backup e dados de exemplo.
- **6 cenários de ponta a ponta** (Playwright), rodando em **desktop e celular** (12 execuções) sobre o build de produção: cadastro de produto, pedido completo com baixa e devolução de estoque, limite de estoque, vitrine enviando para o WhatsApp, link inválido e **uso sem internet**.

O GitHub Actions roda tudo a cada push e só publica no GitHub Pages se todos os testes passarem.

## Tecnologias

React 19 · TypeScript · Vite · React Router · Dexie (IndexedDB) · Service Worker / PWA · Vitest · Playwright · GitHub Actions · GitHub Pages

## Rodando localmente

```bash
npm install
npm run dev          # http://localhost:5173/pedidos-offline/
npm test             # testes unitários e de banco
npx playwright install chromium
npm run test:e2e     # testes de ponta a ponta (faz o build e sobe o preview sozinho)
```

## Estrutura

```
src/
  domain/          regras de negócio puras (sem React)
    money.ts       formatação e leitura de valores em reais
    order.ts       carrinho, totais, troco, estoque, validação e fluxo de status
    whatsapp.ts    telefone, link wa.me e mensagem do pedido
    share.ts       vitrine compactada dentro do link
    stats.ts       resumo de vendas do painel
  data/
    db.ts          banco local (Dexie), transações e backup
    seed.ts        loja de exemplo
  components/      formulário de pedido (usado no PDV e na vitrine) e UI
  pages/           Painel, Pedidos, Novo pedido, Detalhe, Produtos, Loja, Vitrine
public/sw.js       service worker (modo offline)
e2e/               testes Playwright
```

## Limitações conhecidas

- Os dados ficam no aparelho: para usar em dois celulares, é preciso exportar e importar o backup.
- O link da vitrine é uma “foto” do catálogo: depois de mudar preços ou produtos, gere o link de novo.
- As fotos dos produtos não vão para a vitrine, para o link continuar curto.

## Próximos passos

- Sincronizar entre dois aparelhos sem servidor central (por exemplo, exportando as mudanças em vez do backup inteiro).
- Relatório mensal em PDF gerado no próprio navegador.
- Vitrine com fotos, hospedando as imagens em um lugar gratuito e mantendo só os links no catálogo.

---

Feito por **Expedito Farias de Melo** · [Portfólio](https://expeditoz.github.io/portfolio/) · [LinkedIn](https://www.linkedin.com/in/expedito-farias-de-melo-259b55342/)

Desenvolvido com apoio do Claude Code como par de programação.

Licença MIT.
