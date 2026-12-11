/**
 * Dinheiro é sempre guardado em centavos (inteiros), nunca em float:
 * 0,1 + 0,2 em ponto flutuante dá 0,30000000000000004.
 */
const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number): string {
  // Intl usa espaço não separável depois de "R$"; trocamos por espaço comum
  // para o texto ficar igual em todo lugar (inclusive no WhatsApp).
  return fmt.format(cents / 100).replace(/ /g, " ");
}

/** Converte o que o usuário digitou ("12,50", "R$ 1.234,5", "7") em centavos. */
export function parseBRL(input: string): number | null {
  const clean = input.replace(/[R$\s]/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$|^\d+(\.\d{1,2})$/.test(clean)) return null;
  let normalized: string;
  if (clean.includes(",")) normalized = clean.replace(/\./g, "").replace(",", ".");
  else if (/^\d+\.\d{1,2}$/.test(clean)) normalized = clean; // "12.5" digitado com ponto
  else normalized = clean.replace(/\./g, "");
  const value = Math.round(Number(normalized) * 100);
  return Number.isFinite(value) ? value : null;
}
