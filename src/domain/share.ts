import type { Product, Settings } from "./types";

/**
 * Vitrine compartilhável SEM servidor: o catálogo inteiro vai dentro do link.
 * O JSON é compactado (deflate) e codificado em base64url. Quem abre o link
 * vê os produtos e manda o pedido pelo WhatsApp da loja.
 */
export interface SharedCatalog {
  v: 1;
  s: Pick<Settings, "storeName" | "whatsapp" | "deliveryFeeCents" | "pixKey" | "address">;
  p: { i: string; n: string; c: string; d?: string; pr: number; out?: 1 }[];
}

export function toShared(settings: Settings, products: Product[]): SharedCatalog {
  return {
    v: 1,
    s: {
      storeName: settings.storeName,
      whatsapp: settings.whatsapp,
      deliveryFeeCents: settings.deliveryFeeCents,
      ...(settings.pixKey ? { pixKey: settings.pixKey } : {}),
      ...(settings.address ? { address: settings.address } : {}),
    },
    p: products
      .filter((p) => p.active)
      .map((p) => ({
        i: p.id,
        n: p.name,
        c: p.category,
        ...(p.description ? { d: p.description } : {}),
        pr: p.priceCents,
        ...(p.stock === 0 ? { out: 1 as const } : {}),
      })),
  };
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function encodeCatalog(c: SharedCatalog): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(c));
  return toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decodeCatalog(data: string): Promise<SharedCatalog> {
  const bytes = await pipe(fromBase64Url(data), new DecompressionStream("deflate-raw"));
  const parsed = JSON.parse(new TextDecoder().decode(bytes));
  if (parsed?.v !== 1 || !parsed.s || !Array.isArray(parsed.p)) throw new Error("Link de vitrine inválido");
  return parsed as SharedCatalog;
}
