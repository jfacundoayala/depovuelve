// Lecturas por simulación: no se firma nada ni se paga comisión.
import { Account, BASE_FEE, Contract, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import * as rpc from "@stellar/stellar-sdk/rpc";
import contrato from "../contrato.json";
import { arg } from "./argumentos";
import { CONTRACT_ID, PASSPHRASE, USDC, USDC_ID, horizonGet, server, type CuentaHorizon } from "./config";
import { ErrorDeContrato, origenDelError } from "./envio";
import { xlmLibre } from "./saldos";
import type { Acuerdo, Concepto, Config, Estado, FinPropuesto, Garantia, Historial, Rubro, Totales } from "./tipos";

/** Cuenta que existe en Testnet, solo para simular lecturas. No firma nada. */
const LECTOR: string = contrato.lector;

export async function leer<T>(contractId: string, metodo: string, ...args: xdr.ScVal[]): Promise<T> {
  const tx = new TransactionBuilder(new Account(LECTOR, "0"), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(metodo, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new ErrorDeContrato(sim.error, origenDelError(sim));
  return scValToNative(sim.result!.retval) as T;
}

/**
 * Para leer un saldo: sin línea de confianza (error 13 del token) vale 0.
 * Cualquier otra falla, como un corte de red, sigue siendo un error.
 */
export function sinLineaEsCero(e: unknown): bigint {
  if (e instanceof ErrorDeContrato && e.message.includes("Error(Contract, #13)")) return 0n;
  throw e;
}

/** scValToNative devuelve los enums sin datos como ["Activa"]. */
const enumNativo = (v: unknown) => (Array.isArray(v) ? v[0] : v);

/** Los rubros tal como llegan de la red, con el concepto como texto. */
export function rubrosNativos(v: unknown): Rubro[] {
  if (!Array.isArray(v)) return [];
  return v.map((r: { concepto: unknown; monto: bigint; prueba: Uint8Array }) => ({
    concepto: enumNativo(r.concepto) as Concepto,
    monto: r.monto,
    prueba: r.prueba,
  }));
}

function normalizar(id: number, g: Omit<Garantia, "id"> & { estado: unknown; rubros: unknown }): Garantia {
  return { ...g, id, estado: enumNativo(g.estado) as Estado, rubros: rubrosNativos(g.rubros) };
}

let configPromesa: Promise<Config> | null = null;

export const lectura = {
  cantidad: async () => Number(await leer<bigint>(CONTRACT_ID, "cantidad")),
  totales: () => leer<Totales>(CONTRACT_ID, "totales"),
  /** Token, tesorería, tarifa, plazo mínimo, recibo y bóveda. No cambia nunca. */
  config: () =>
    (configPromesa ??= leer<Config>(CONTRACT_ID, "config").catch((e) => {
      // Un corte de red no puede dejarla fallada para siempre: la próxima lectura la vuelve a pedir.
      configPromesa = null;
      throw e;
    })),
  garantia: async (id: number) => normalizar(id, await leer(CONTRACT_ID, "obtener", arg.u64(id))),
  /** La propuesta de acuerdo abierta de una garantía, o null. */
  acuerdo: (id: number) => leer<Acuerdo | null>(CONTRACT_ID, "acuerdo", arg.u64(id)),
  /** La propuesta abierta de otra fecha de fin, o null. */
  finPropuesto: (id: number) => leer<FinPropuesto | null>(CONTRACT_ID, "fin_propuesto", arg.u64(id)),
  /** Lo que valen hoy en el vault todas las garantías juntas, a través del puente. */
  valorEnVault: async (puente: string) =>
    leer<bigint>(puente, "valor", arg.i128(await leer<bigint>(puente, "cuotas_de", arg.direccion(CONTRACT_ID)))),
  valorActual: (id: number) => leer<bigint>(CONTRACT_ID, "valor_actual", arg.u64(id)),
  retirable: (quien: string) => leer<bigint>(CONTRACT_ID, "retirable", arg.direccion(quien)),
  /** Historial público de una cuenta. */
  historial: async (quien: string) => {
    const h = await leer<Record<keyof Historial, number | bigint>>(CONTRACT_ID, "historial", arg.direccion(quien));
    return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Number(v)])) as Historial;
  },
  /** Recibos rDEPO de una cuenta: lo que tiene depositado en garantías abiertas. */
  recibos: async (quien: string) => leer<bigint>((await lectura.config()).recibo, "balance", arg.direccion(quien)),
  /** Recibos en circulación: tiene que ser igual a lo guardado. */
  recibosTotal: async () => leer<bigint>((await lectura.config()).recibo, "total"),
  saldoUsdc: (quien: string) => leer<bigint>(USDC_ID, "balance", arg.direccion(quien)),
  permiso: (de: string) => leer<bigint>(USDC_ID, "allowance", arg.direccion(de), arg.direccion(CONTRACT_ID)),
  /** Las últimas `n` garantías, de la más nueva a la más vieja. */
  ultimas: async (n = 30) => {
    const total = await lectura.cantidad();
    const ids = Array.from({ length: Math.min(n, total) }, (_, i) => total - i);
    return Promise.all(ids.map((id) => lectura.garantia(id)));
  },
  ledger: async () => (await server.getLatestLedger()).sequence,
};

/** Estado de la cuenta en la red clásica: si existe y si acepta USDC. Si Horizon no responde, falla: no es lo mismo que no existir. */
export async function cuenta(direccion: string): Promise<{ existe: boolean; aceptaUsdc: boolean; xlm: string; xlmLibre: number }> {
  const c = await horizonGet<CuentaHorizon>(`/accounts/${encodeURIComponent(direccion)}`);
  if (!c) return { existe: false, aceptaUsdc: false, xlm: "0", xlmLibre: 0 };
  const aceptaUsdc = c.balances.some((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
  const xlm = c.balances.find((b) => b.asset_type === "native")?.balance ?? "0";
  return { existe: true, aceptaUsdc, xlm, xlmLibre: xlmLibre(c) };
}

export async function friendbot(direccion: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(direccion)}`, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error("Friendbot no respondió. Probá de nuevo en un rato.");
}
