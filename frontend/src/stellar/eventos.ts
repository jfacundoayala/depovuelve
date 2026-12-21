// La historia de los contratos: junta Stellar Expert (completa) con el RPC (últimos días).
import { scValToNative, xdr } from "@stellar/stellar-sdk/base";
import * as rpc from "@stellar/stellar-sdk/rpc";
import { CONTRACT_ID, EXPLORADOR, HORIZON_URL, server } from "./config";
import { fecha, usdc } from "./formato";
import { rubrosNativos } from "./lecturas";
import type { Concepto } from "./tipos";

export type Movimiento = {
  id: string;
  /** Segundos Unix. */
  ts: number;
  tipo: string;
  garantia?: number;
  /** Positivo si entra al contrato, negativo si sale, undefined si no mueve plata. */
  monto?: bigint;
  /** Cuenta que recibe o deposita, si aplica. */
  cuenta?: string;
  motivo?: string;
  /** Link al explorador. */
  enlace: string;
};

export const RUBRO_CORTO: Record<Concepto, string> = {
  RentaImpaga: "renta",
  Servicios: "servicios",
  Danos: "daños",
  Limpieza: "limpieza",
};

/** Convierte un evento del contrato en un movimiento legible. */
export function aMovimiento(
  id: string,
  ts: number,
  topicos: xdr.ScVal[],
  cuerpo: xdr.ScVal,
  enlace: string,
): Movimiento {
  const tipo = String(scValToNative(topicos[0]));
  const datos = (scValToNative(cuerpo) ?? {}) as Record<string, unknown>;
  const nativo = (i: number) => (topicos[i] ? scValToNative(topicos[i]) : undefined);
  const base: Movimiento = { id, ts, tipo, enlace };
  const garantia = typeof nativo(1) === "bigint" ? Number(nativo(1)) : undefined;
  const motivo = (v: unknown) => (Array.isArray(v) ? String(v[0]) : v === undefined ? undefined : String(v));
  switch (tipo) {
    case "creada": {
      // La tarifa entra al contrato al crear y queda retenida hasta el depósito.
      const tarifa = datos.tarifa as bigint;
      return { ...base, garantia, monto: tarifa > 0n ? tarifa : undefined, cuenta: nativo(2) as string, motivo: "Tarifa" };
    }
    case "depositada":
      return { ...base, garantia, monto: datos.monto as bigint, cuenta: nativo(2) as string };
    case "pago":
      return { ...base, garantia, monto: -(datos.monto as bigint), cuenta: nativo(2) as string, motivo: motivo(datos.motivo) };
    case "retirado":
      return { ...base, monto: -(datos.monto as bigint), cuenta: datos.destino as string };
    case "pago_retenido":
      return { ...base, cuenta: nativo(1) as string, motivo: `Retenido ${usdc(datos.monto as bigint)} USDC` };
    case "reclamo": {
      const rubros = rubrosNativos(datos.rubros);
      const detalle = rubros.length
        ? `: ${rubros.map((r) => `${RUBRO_CORTO[r.concepto] ?? r.concepto} ${usdc(r.monto)}`).join(", ")}`
        : "";
      return { ...base, garantia, motivo: `Reclamo de ${usdc(datos.monto as bigint)} USDC${detalle}` };
    }
    case "cerrada":
      return { ...base, garantia, motivo: motivo(nativo(2)) };
    case "acuerdo_propuesto":
      return { ...base, garantia, cuenta: nativo(2) as string, motivo: `Propone ${usdc(datos.al_propietario as bigint)} USDC al propietario` };
    case "cambio_de_fin":
      return { ...base, garantia, cuenta: nativo(2) as string, motivo: `Propone terminar el ${fecha(Number(datos.fin))}` };
    case "fin_cambiado":
      return { ...base, garantia, motivo: `Ahora termina el ${fecha(Number(datos.fin))}` };
    case "fin_descartado":
      return { ...base, garantia, cuenta: nativo(2) as string, motivo: "Queda la fecha de antes" };
    default:
      return { ...base, garantia };
  }
}

/** Ledgers que el RPC revisa como máximo en cada pedido de eventos. */
const TRAMO = 10_000;

/**
 * Todos los movimientos del contrato: la historia completa sale de la API de
 * Stellar Expert y los de los últimos días, del RPC de Soroban (que guarda unos
 * 7 días). Si una de las dos fuentes falla, alcanza con la otra.
 */
export async function movimientos(): Promise<{ lista: Movimiento[]; desde?: number }> {
  if (!CONTRACT_ID) return { lista: [] };
  return eventosDe([CONTRACT_ID], aMovimiento);
}

type LeerEvento<T> = (id: string, ts: number, topicos: xdr.ScVal[], cuerpo: xdr.ScVal, enlace: string) => T;

const API_EXPERT = "https://api.stellar.expert/explorer/testnet";

/**
 * El mismo evento tiene otro formato de id en cada fuente: en el RPC
 * `0027307341938475008-0000000001`, en Stellar Expert `027307341938475009-0001`.
 * La primera parte es la operación, y el RPC las cuenta desde 0 y Stellar Expert
 * desde 1. Una transacción de Soroban tiene una sola operación: alcanza con la
 * transacción (se descartan los 12 bits de la operación) y el número de evento.
 */
export function claveEvento(id: string): string {
  const [op, n = "0"] = id.split("-");
  return `${BigInt(op) >> 12n}-${Number(n)}`;
}

/** Hash de la transacción de una operación, para enlazarla en Stellar Expert. */
async function hashDeOperacion(op: string): Promise<string | undefined> {
  const r = await fetch(`${HORIZON_URL}/operations/${op}`);
  if (!r.ok) return undefined;
  return ((await r.json()) as { transaction_hash?: string }).transaction_hash;
}

type RegistroExpert = { id: string; ts: number; contract: string; topicsXdr: string[]; bodyXdr: string };

/** La historia completa de eventos de un contrato, según Stellar Expert (hasta 1.000). */
async function historiaExpert<T>(contrato: string, leerEvento: LeerEvento<T>): Promise<{ clave: string; valor: T }[]> {
  const registros: RegistroExpert[] = [];
  let url = `${API_EXPERT}/contract/${contrato}/events?order=desc&limit=200`;
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Stellar Expert respondió ${r.status}`);
    const j = (await r.json()) as { _links: { next?: { href: string } }; _embedded: { records: RegistroExpert[] } };
    registros.push(...j._embedded.records);
    if (j._embedded.records.length < 200 || !j._links.next) break;
    url = `https://api.stellar.expert${j._links.next.href}`;
  }
  const ops = [...new Set(registros.map((e) => String(BigInt(e.id.split("-")[0]))))];
  const hashes = new Map(await Promise.all(ops.map(async (op) => [op, await hashDeOperacion(op).catch(() => undefined)] as const)));
  return registros.map((e) => {
    const hash = hashes.get(String(BigInt(e.id.split("-")[0])));
    const enlace = hash ? `${EXPLORADOR}/tx/${hash}` : `${EXPLORADOR}/contract/${contrato}`;
    const topicos = e.topicsXdr.map((t) => xdr.ScVal.fromXDR(t, "base64"));
    return { clave: claveEvento(e.id), valor: leerEvento(e.id, e.ts, topicos, xdr.ScVal.fromXDR(e.bodyXdr, "base64"), enlace) };
  });
}

/**
 * Los eventos de esos contratos, del más nuevo al más viejo. Junta la historia
 * de Stellar Expert con los últimos días del RPC, sin repetir. `desde` solo
 * viene cuando faltó Stellar Expert y la lista son únicamente los últimos días.
 */
export async function eventosDe<T extends { id: string; ts: number }>(
  contratos: string[],
  leerEvento: LeerEvento<T>,
): Promise<{ lista: T[]; desde?: number }> {
  const [recientes, historia] = await Promise.allSettled([
    eventosRecientes(contratos, leerEvento),
    Promise.all(contratos.map((c) => historiaExpert(c, leerEvento))).then((x) => x.flat()),
  ]);
  if (recientes.status === "rejected" && historia.status === "rejected") throw recientes.reason;
  const porClave = new Map<string, T>();
  if (historia.status === "fulfilled") for (const { clave, valor } of historia.value) porClave.set(clave, valor);
  // El RPC trae el hash exacto: si los dos tienen el evento, gana el del RPC.
  if (recientes.status === "fulfilled") for (const e of recientes.value.lista) porClave.set(claveEvento(e.id), e);
  const lista = [...porClave.values()].sort((a, b) => b.ts - a.ts || b.id.localeCompare(a.id));
  const desde = historia.status === "rejected" && recientes.status === "fulfilled" ? recientes.value.desde : undefined;
  return { lista, desde };
}

/** Los eventos de esos contratos en los últimos días, según el RPC de Soroban. */
async function eventosRecientes<T extends { id: string; ts: number }>(
  contratos: string[],
  leerEvento: LeerEvento<T>,
): Promise<{ lista: T[]; desde?: number }> {
  const { oldestLedger, latestLedger, oldestLedgerCloseTime } = (await server.getHealth()) as rpc.Api.GetHealthResponse & {
    oldestLedgerCloseTime?: string;
  };
  const filtros: rpc.Api.EventFilter[] = [{ type: "contract", contractIds: contratos }];
  // El RPC revisa como mucho un tramo por pedido: se pide cada tramo en paralelo.
  const inicios: number[] = [];
  for (let l = oldestLedger + 1; l <= latestLedger; l += TRAMO) inicios.push(l);
  const tramos = await Promise.all(
    inicios.map(async (inicio) => {
      const eventos: rpc.Api.EventResponse[] = [];
      let r = await server.getEvents({ startLedger: inicio, endLedger: inicio + TRAMO, filters: filtros, limit: 200 });
      eventos.push(...r.events);
      // Un tramo con más de 200 eventos sigue por el cursor.
      for (let i = 0; r.events.length === 200 && i < 10; i++) {
        r = await server.getEvents({ cursor: r.cursor, filters: filtros, limit: 200 });
        eventos.push(...r.events.filter((e) => e.ledger < inicio + TRAMO));
      }
      return eventos;
    }),
  );
  const lista = tramos
    .flat()
    .map((e) =>
      leerEvento(
        e.id,
        Math.floor(new Date(e.ledgerClosedAt).getTime() / 1000),
        e.topic,
        e.value,
        `${EXPLORADOR}/tx/${e.txHash}`,
      ),
    )
    .sort((a, b) => b.ts - a.ts || b.id.localeCompare(a.id));
  return { lista, desde: oldestLedgerCloseTime ? Number(oldestLedgerCloseTime) : undefined };
}
