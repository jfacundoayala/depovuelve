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

/** "1.234,5" o "1234.5" → unidad mínima. null si no es un monto válido. */
export function aUnidad(texto: string): bigint | null {
  const limpio = texto.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,7})?$/.test(limpio)) return null;
  const [ent, frac = ""] = limpio.split(".");
  return BigInt(ent) * UNIDAD + BigInt(frac.padEnd(7, "0"));
}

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

export const fecha = (ts: number | bigint) =>
  new Date(Number(ts) * 1000).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

/** SHA-256 de un archivo, calculado en el navegador. El archivo no sale del dispositivo. */
export async function huella(archivo: File): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", await archivo.arrayBuffer()));
}

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
