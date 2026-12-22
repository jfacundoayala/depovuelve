// Cuentas de saldo, sin tocar la red: cuántos XLM se pueden gastar y cuánto USDC falta.
import type { CuentaHorizon } from "./config";
import { UNIDAD } from "./config";

/** XLM que la red inmoviliza por la cuenta (dos) y por cada cosa que guarda. */
const RESERVA = 0.5;
/** Lo que se aparta de una compra: una línea de confianza nueva y la comisión. */
const MARGEN = RESERVA + 0.1;

/** Los XLM que la cuenta puede gastar: el saldo menos lo que la red le reserva. */
export function xlmLibre(c: CuentaHorizon): number {
  const nativo = c.balances.find((b) => b.asset_type === "native");
  const reservas = 2 + (c.subentry_count ?? 0) + (c.num_sponsoring ?? 0) - (c.num_sponsored ?? 0);
  return Math.max(0, Number(nativo?.balance ?? 0) - Number(nativo?.selling_liabilities ?? 0) - reservas * RESERVA);
}

/** ¿Alcanzan los XLM libres para una compra que cuesta eso? */
export const alcanzanXlm = (libre: number, cuesta: number) => libre >= cuesta + MARGEN;

/** El USDC que falta comprar para llegar a `necesita`, con 7 decimales. undefined si ya alcanza. */
export function usdcQueFalta(tiene: bigint, necesita: string): string | undefined {
  const falta = BigInt(necesita) * UNIDAD - tiene;
  if (falta <= 0n) return undefined;
  return `${falta / UNIDAD}.${(falta % UNIDAD).toString().padStart(7, "0")}`;
}
