// Montos, fechas y huellas para mostrar en pantalla.
import { UNIDAD } from "./config";

/** Monto en USDC con dos decimales, formato argentino. */
export function usdc(n: bigint, decimales = 2): string {
  const negativo = n < 0n;
  const abs = negativo ? -n : n;
  const entero = abs / UNIDAD;
  const frac = (abs % UNIDAD).toString().padStart(7, "0").slice(0, decimales);
  return `${negativo ? "-" : ""}${entero.toLocaleString("es-AR")}${decimales ? "," + frac : ""}`;
}

/** Como `usdc`, pero sin esconder decimales: para el monto que se está por firmar. */
export function usdcExacto(n: bigint): string {
  const [ent, frac] = usdc(n, 7).split(",");
  return `${ent},${frac.replace(/0{1,5}$/, "")}`;
}

/**
 * Lo que escribió la persona, con punto decimal, o null si no se entiende.
 * El punto es de miles solo si agrupa de a tres ("1.234" o "1.234,5"); si no,
 * es decimal ("1.5"). Con coma, la coma es siempre el decimal.
 */
function leerNumero(texto: string): string | null {
  const t = texto.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) return t.replace(/\./g, "").replace(",", ".");
  return /^\d+([.,]\d+)?$/.test(t) ? t.replace(",", ".") : null;
}

/** "1.234,5", "1234,5" o "1.5" → unidad mínima. null si no es un monto válido. */
export function aUnidad(texto: string): bigint | null {
  const [ent, frac = ""] = (leerNumero(texto) ?? "x").split(".");
  if (!/^\d+$/.test(ent) || frac.length > 7) return null;
  return BigInt(ent) * UNIDAD + BigInt(frac.padEnd(7, "0"));
}

/** Un número común (días, minutos), leído con las mismas reglas que un monto. */
export const aNumero = (texto: string): number => Number(leerNumero(texto) ?? NaN);

/** 0,05 → "5,00 %". */
export const porciento = (n: number) => `${(n * 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;

export const corta = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function duracion(segundos: number): string {
  if (segundos <= 0) return "0 s";
  const d = Math.floor(segundos / 86400);
  if (d > 0) return `${d} d ${Math.floor((segundos % 86400) / 3600)} h`;
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.floor(segundos % 60);
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${s.toString().padStart(2, "0")} s`;
  return `${s} s`;
}

/** Un plazo en palabras, para leerlo antes de firmar: "15 días", "5 minutos". */
export function plazoEnPalabras(segundos: number): string {
  const partes: string[] = [];
  let resto = Math.max(0, Math.floor(segundos));
  for (const [n, uno, varios] of [
    [86_400, "día", "días"],
    [3_600, "hora", "horas"],
    [60, "minuto", "minutos"],
    [1, "segundo", "segundos"],
  ] as const) {
    const c = Math.floor(resto / n);
    resto -= c * n;
    if (c > 0 && partes.length < 2) partes.push(`${c.toLocaleString("es-AR")} ${c === 1 ? uno : varios}`);
  }
  return partes.join(" y ") || "0 segundos";
}

export const fecha = (ts: number | bigint) =>
  new Date(Number(ts) * 1000).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

/** SHA-256 de un archivo, calculado en el navegador. El archivo no sale del dispositivo. */
export async function huella(archivo: File): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", await archivo.arrayBuffer()));
}

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
