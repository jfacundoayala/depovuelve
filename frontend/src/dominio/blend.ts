// Rendimiento real: el vault que presta en Blend. El inversor es el mismo
// contrato de siempre; lo que cambia es de dónde sale el interés.
import { Asset, Contract } from "@stellar/stellar-sdk/base";
import ids from "../blend.json";
import { PASSPHRASE, arg, comprarActivo, enviarSoroban, leer, precioEnXlm } from "../stellar";
import type { Posicion } from "./vault";

export const BLEND = ids;
/** Blend tiene en Testnet su propio USDC de prueba, distinto del de Circle. */
export const USDC_BLEND = new Asset("USDC", ids.emisor);
const TOKEN = USDC_BLEND.contractId(PASSPHRASE);
const ANIO = 31_536_000;

/** Lo que informa el pool, tal como llega de la red. Tasas de interés con 7 decimales. */
export type Reserva = {
  config: { util: number; r_base: number; r_one: number; r_two: number; r_three: number };
  data: { b_rate: bigint; d_rate: bigint; b_supply: bigint; d_supply: bigint; ir_mod: bigint; last_time: bigint };
};

export type Pool = {
  /** Lo que vale una share, con 12 decimales, en el segundo `hora`. */
  tasa: number;
  hora: number;
  depositado: bigint;
  prestado: bigint;
  /** Qué parte de lo depositado está prestada, de 0 a 1. */
  uso: number;
  /** Interés anual que pagan los que piden prestado. */
  pagan: number;
  /** Qué parte de ese interés va al seguro del pool. */
  seguro: number;
  /** Interés anual que reciben los que depositan. */
  reciben: number;
};

/** La cuenta de interés de Blend v2, con los datos del pool. `seguro` viene con 7 decimales. */
export function aPool({ config: c, data: d }: Reserva, seguro: number): Pool {
  const depositado = (d.b_supply * d.b_rate) / 10n ** 12n;
  const prestado = (d.d_supply * d.d_rate) / 10n ** 12n;
  const uso = depositado === 0n ? 0 : Number(prestado) / Number(depositado);
  const [meta, base, uno, dos, tres] = [c.util, c.r_base, c.r_one, c.r_two, c.r_three].map((n) => n / 1e7);
  const ajuste = Number(d.ir_mod) / 1e7;
  let pagan: number;
  if (uso <= meta) pagan = (base + (uso / meta) * uno) * ajuste;
  else if (uso <= 0.95) pagan = (base + uno + ((uso - meta) / (0.95 - meta)) * dos) * ajuste;
  else pagan = (base + uno + dos) * ajuste + ((uso - 0.95) / 0.05) * tres;
  const parte = seguro / 1e7;
  return {
    tasa: Number(d.b_rate),
    hora: Number(d.last_time),
    depositado,
    prestado,
    uso,
    pagan,
    seguro: parte,
    reciben: pagan * uso * (1 - parte),
  };
}

/** Lo que vale una share (12 decimales) en otro segundo, al interés de hoy. */
export const tasaEn = (p: Pool, hora: number): number => p.tasa * (1 + (p.reciben * Math.max(0, hora - p.hora)) / ANIO);

/** Lo que valen unas shares a esa tasa. Redondea para abajo, como el contrato. */
export const valorA = (shares: bigint, tasa: number): bigint => (shares * BigInt(Math.floor(tasa))) / 10n ** 12n;

/** Las shares que da un monto a esa tasa. */
export const sharesA = (monto: bigint, tasa: number): bigint => (monto * 10n ** 12n) / BigInt(Math.floor(tasa));

/** El inversor no deja una posición de menos de 1 share. */
const MIN_SHARES = 10_000_000n;

/**
 * Las shares que hay que devolver para cobrar `monto`, redondeadas para arriba
 * para no quedar cortos. Si no se puede, devuelve por qué.
 */
export function sharesParaCobrar(monto: bigint | null, shares: bigint, tasa: number): bigint | string {
  if (!monto || monto <= 0n) return "Escribí un monto mayor que cero.";
  if (monto > valorA(shares, tasa)) return "No tenés tanto invertido.";
  const t = BigInt(Math.floor(tasa));
  const justas = (monto * 10n ** 12n + t - 1n) / t;
  const devuelve = justas < shares ? justas : shares;
  const queda = shares - devuelve;
  if (queda > 0n && queda < MIN_SHARES) return "Quedaría menos de 1 share invertida. Sacá un poco menos, o retirá todo.";
  return devuelve;
}

/** La tasa con 10 decimales: "1,0813822634". */
export const conDecimales = (tasa: number): string => {
  const t = BigInt(Math.floor(tasa)) / 100n;
  return `${t / 10n ** 10n},${(t % 10n ** 10n).toString().padStart(10, "0")}`;
};

/** Qué pasa en un año con cada 100 USDC del pool, paso por paso. */
export function reparto100(p: Pool) {
  const prestados = 100 * p.uso;
  const interes = prestados * p.pagan;
  const alSeguro = interes * p.seguro;
  return { prestados, interes, alSeguro, tuyo: interes - alSeguro };
}

export type EstadoBlend = { activos: bigint; shares: bigint; respaldo: bigint };

export const blend = {
  pool: async (): Promise<Pool> => {
    const [reserva, config] = await Promise.all([
      leer<Reserva>(BLEND.pool, "get_reserve", arg.direccion(TOKEN)),
      leer<{ bstop_rate: number }>(BLEND.pool, "get_config"),
    ]);
    return aPool(reserva, config.bstop_rate);
  },
  estado: () => leer<EstadoBlend>(BLEND.vault, "estado"),
  posicion: (de: string) => leer<Posicion>(BLEND.inversor, "posicion", arg.direccion(de)),
  /** Una cuenta que nunca tuvo este USDC no tiene saldo para leer. */
  saldo: (de: string) => leer<bigint>(TOKEN, "balance", arg.direccion(de)).catch(() => 0n),
  /** Cuántos XLM de prueba cuesta hoy ese USDC en el DEX. */
  cotizar: (monto: string) => precioEnXlm(USDC_BLEND, monto),
  comprar: (quien: string, monto: string) => comprarActivo(quien, USDC_BLEND, monto),
  invertir: (de: string, monto: bigint) =>
    enviarSoroban<bigint>(de, new Contract(BLEND.inversor).call("invertir", arg.direccion(de), arg.i128(monto))),
  retirar: (a: string, shares: bigint) =>
    enviarSoroban<bigint>(a, new Contract(BLEND.inversor).call("retirar", arg.direccion(a), arg.i128(shares))),
};
