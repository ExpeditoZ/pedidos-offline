// Gera os ícones PNG do PWA a partir de public/icon.svg (uso: node scripts/gerar-icones.mjs)
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";

const svg = await readFile("public/icon.svg", "utf8");
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}`);
  await page.screenshot({ path: `public/icon-${size}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
console.log("ícones gerados");
