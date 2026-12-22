// Equivalente en colones de un monto en dólares.
//
// La Ley 7527 (art. 57) deja pagar en colones un alquiler pactado en dólares,
// al tipo de cambio de venta del Banco Central del día. Ese dato lo publica el
// Ministerio de Hacienda, pero su API solo responde desde Costa Rica. Si no
// responde, se usa una referencia pública y la web avisa que es aproximada.

import { UNIDAD } from "../stellar";

export type TipoDeCambio = { venta: number; fuente: "bccr" | "referencia" };

const HACIENDA = "https://api.hacienda.go.cr/indicadores/tc/dolar";
const REFERENCIA = "https://open.er-api.com/v6/latest/USD";

async function leerJson(url: string): Promise<unknown> {
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), 6000);
  try {
    const r = await fetch(url, { signal: control.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(corte);
  }
}

/** Saca el tipo de venta de la respuesta de Hacienda: { venta: { valor } }. */
export function ventaDeHacienda(d: unknown): number | undefined {
  const v = (d as { venta?: { valor?: unknown } })?.venta?.valor;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Saca colones por dólar de la referencia: { rates: { CRC } }. */
export function crcDeReferencia(d: unknown): number | undefined {
  const n = Number((d as { rates?: { CRC?: unknown } })?.rates?.CRC);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

let promesa: Promise<TipoDeCambio | undefined> | null = null;

/** Tipo de cambio del día. Se pide una sola vez por visita. */
export function tipoDeCambio(): Promise<TipoDeCambio | undefined> {
  promesa ??= (async () => {
    try {
      const v = ventaDeHacienda(await leerJson(HACIENDA));
      if (v) return { venta: v, fuente: "bccr" as const };
    } catch {
      // Fuera de Costa Rica Hacienda no responde: se usa la referencia.
    }
    try {
      const v = crcDeReferencia(await leerJson(REFERENCIA));
      if (v) return { venta: v, fuente: "referencia" as const };
    } catch {
      // Sin red: no se muestra el equivalente.
    }
    return undefined;
  })();
  return promesa;
}

/** "₡1.108.800" a partir de un monto en la unidad mínima de USDC. */
export function enColones(monto: bigint, tc: TipoDeCambio): string {
  const dolares = Number(monto) / Number(UNIDAD);
  return "₡" + Math.round(dolares * tc.venta).toLocaleString("es-CR");
}

export const notaCambio = (tc: TipoDeCambio) =>
  tc.fuente === "bccr"
    ? `al tipo de venta del BCCR (₡${tc.venta.toLocaleString("es-CR")})`
    : `aproximado, ₡${tc.venta.toLocaleString("es-CR", { maximumFractionDigits: 0 })} por dólar`;
