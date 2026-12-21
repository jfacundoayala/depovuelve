// Rendimiento del depósito: la web invierte a través del contrato inversor y
// lee los números generales del vault.
import { Contract, scValToNative } from "@stellar/stellar-sdk/base";
import ids from "./vault.json";
import { arg, enviarSoroban, eventosDe, leer } from "./stellar";

export const VAULT_ID: string = ids.vault;
export const INVERSOR_ID: string = ids.inversor;

export type Posicion = { shares: bigint; precio: bigint; invertido: bigint; valor: bigint; ganancia: bigint };
export type EstadoVault = { activos: bigint; shares: bigint; accrues: number };

/** Cada `accrue` simula un mes de rendimiento. */
export const ACCRUES_POR_ANIO = 12;

/**
 * APY estimado: el crecimiento promedio del precio por share en cada `accrue`,
 * repetido durante un año. Con un solo accrue(5): 1,05^12 - 1 = 79,59 %.
 * Sin ningún accrue todavía no hay con qué estimar.
 */
export function apyEstimado(precio: bigint, accrues: number): number | undefined {
  if (accrues < 1) return undefined;
  return (Number(precio) / 1e7) ** (ACCRUES_POR_ANIO / accrues) - 1;
}

/** Lo que ganaría un monto en un año si el vault siguiera a ese ritmo. Es una cuenta, no una promesa. */
export const gananciaAnual = (monto: bigint, apy: number): bigint => BigInt(Math.round((Number(monto) * apy) / 100_000)) * 100_000n;

let adminPromesa: Promise<string> | null = null;

export const vault = {
  estado: () => leer<EstadoVault>(VAULT_ID, "estado"),
  precio: () => leer<bigint>(VAULT_ID, "precio_por_share"),
  /** No cambia nunca. */
  admin: () =>
    (adminPromesa ??= leer<string>(VAULT_ID, "admin").catch((e) => {
      adminPromesa = null;
      throw e;
    })),
  posicion: (de: string) => leer<Posicion>(INVERSOR_ID, "posicion", arg.direccion(de)),

  invertir: (de: string, monto: bigint) =>
    enviarSoroban<bigint>(de, new Contract(INVERSOR_ID).call("invertir", arg.direccion(de), arg.i128(monto))),
  retirar: (a: string, shares: bigint) =>
    enviarSoroban<bigint>(a, new Contract(INVERSOR_ID).call("retirar", arg.direccion(a), arg.i128(shares))),
  /** Solo lo puede firmar el admin del vault, que pone el interés. */
  accrue: (admin: string, porcentaje: number) =>
    enviarSoroban<bigint>(admin, new Contract(VAULT_ID).call("accrue", arg.u32(porcentaje))),
};

export type MovimientoVault = {
  id: string;
  ts: number;
  tipo: "invirtio" | "retiro" | "vault_accrue" | "otro";
  monto: bigint;
  /** Solo en `accrue`: el precio por share que quedó y el porcentaje. */
  precio?: bigint;
  porcentaje?: number;
  cuenta?: string;
  enlace: string;
};

/** Quién invirtió y retiró (eventos del inversor) y cuándo rindió (eventos del vault). */
export async function movimientosVault(): Promise<MovimientoVault[]> {
  const { lista } = await eventosDe<MovimientoVault>([INVERSOR_ID, VAULT_ID], (id, ts, topicos, cuerpo, enlace) => {
    const tipo = String(scValToNative(topicos[0]));
    const d = (scValToNative(cuerpo) ?? {}) as Record<string, bigint | number>;
    if (tipo === "vault_accrue")
      return { id, ts, enlace, tipo, monto: d.interes as bigint, precio: d.precio as bigint, porcentaje: Number(d.porcentaje) };
    if (tipo === "invirtio" || tipo === "retiro")
      return { id, ts, enlace, tipo, monto: d.monto as bigint, cuenta: String(scValToNative(topicos[1])) };
    // El vault repite cada depósito y retiro con el inversor como cuenta: no se muestran dos veces.
    return { id, ts, enlace, tipo: "otro", monto: 0n };
  });
  return lista.filter((m) => m.tipo !== "otro");
}

/**
 * Al centavo más cercano, para mostrar. El vault redondea a su favor la última
 * cifra: 10 USDC recién invertidos valen 9,9999999 y no tienen que leerse 9,99.
 */
export const centavos = (n: bigint): bigint => ((n < 0n ? n - 50_000n : n + 50_000n) / 100_000n) * 100_000n;

/** Las shares que da el vault por un monto, con su misma cuenta: redondea para abajo. */
export const sharesPor = (monto: bigint, { activos, shares }: EstadoVault): bigint =>
  shares === 0n || activos === 0n ? monto : (monto * shares) / activos;

/**
 * El precio por share después de cada `accrue`, para el gráfico. La red guarda
 * los eventos unos días: si faltan los primeros, arranca en el más viejo que haya.
 * El mes 0 siempre vale 1,00, pero se dibuja solo si también se conoce el mes 1.
 */
export function preciosPorMes(movs: MovimientoVault[], accrues: number, actual: bigint): { mes: number; precio: number }[] {
  const n = (x: bigint) => Number(x) / 1e7;
  // Si todos retiraron, el vault volvió a 1,00: los accrues de antes ya no cuentan.
  const todos = movs.filter((m) => m.tipo === "vault_accrue").sort((a, b) => a.ts - b.ts);
  const vistos = todos.slice(Math.max(0, todos.length - accrues));
  const primero = accrues - vistos.length;
  const puntos = vistos.map((m, i) => ({ mes: primero + i + 1, precio: n(m.precio!) }));
  if (puntos.length === 0) puntos.push({ mes: accrues, precio: n(actual) });
  if (puntos[0].mes === 1) puntos.unshift({ mes: 0, precio: 1 });
  return puntos;
}
