// Mandar una transacción ya firmada y saber con certeza cómo terminó.
// "Falló", "no entró" y "no se sabe" son tres cosas distintas: solo en las dos
// primeras se puede repetir sin miedo a pagar dos veces.
import { TransactionBuilder, type FeeBumpTransaction, type Transaction } from "@stellar/stellar-sdk/base";
import * as rpc from "@stellar/stellar-sdk/rpc";
import { PASSPHRASE, server } from "./config";

/** Segundos que vale una transacción: incluye lo que se tarda en firmarla. */
export const VALIDEZ = 180;

/** Un contrato rechazó la operación. `origen` es el contrato donde nació el error. */
export class ErrorDeContrato extends Error {
  constructor(
    mensaje: string,
    readonly origen?: string,
  ) {
    super(mensaje);
  }
}

/** Se mandó, pero no se pudo confirmar cómo terminó. */
export class SinConfirmar extends Error {
  constructor(readonly hash: string) {
    super(`Transacción sin confirmar: ${hash}`);
  }
}

/** No entró en ningún ledger antes de vencer: ya no puede entrar. */
export class NoEntro extends Error {}

/** El contrato donde nació el error: el primero que lo informa. Los demás solo lo repiten. */
export function origenDelError(r: rpc.DiagnosticEventsInput): string | undefined {
  return rpc.inspectDiagnosticEvents(r).find((e) => e.topics[0] === "error" && e.contractId)?.contractId;
}

/** Simula, y si el contrato la rechaza avisa antes de pedir la firma. */
export async function preparar(borrador: Transaction): Promise<Transaction> {
  const sim = await server.simulateTransaction(borrador);
  if (rpc.Api.isSimulationError(sim)) throw new ErrorDeContrato(sim.error, origenDelError(sim));
  return rpc.assembleTransaction(borrador, sim).build();
}

type Red = Pick<rpc.Server, "sendTransaction" | "getTransaction">;
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Hasta cuándo vale la transacción, en segundos Unix. 0 si no vence. */
function vencimiento(tx: Transaction | FeeBumpTransaction): number {
  const interna = "innerTransaction" in tx ? tx.innerTransaction : tx;
  return Number(interna.timeBounds?.maxTime ?? 0);
}

/**
 * Manda y espera hasta que entra, falla o vence. Si la red está saturada la
 * vuelve a mandar: es la misma transacción, así que no puede cobrarse dos veces.
 */
export async function mandar(
  firmada: string,
  red: Red = server,
  esperar: (ms: number) => Promise<void> = dormir,
): Promise<{ hash: string; final: rpc.Api.GetSuccessfulTransactionResponse }> {
  const tx = TransactionBuilder.fromXDR(firmada, PASSPHRASE);
  const hash = Array.from(tx.hash(), (b) => b.toString(16).padStart(2, "0")).join("");
  const vence = vencimiento(tx);
  let enCola = false;
  // Una consulta por segundo durante la validez, con margen para el último ledger.
  for (let i = 0; i < VALIDEZ + 30; i++) {
    if (!enCola) {
      // Si se corta la conexión al mandarla, pudo haber llegado: se consulta igual.
      const envio = await red.sendTransaction(tx).catch(() => undefined);
      // Al reenviarla, un rechazo puede ser porque la primera ya entró: decide la consulta.
      if (envio?.status === "ERROR" && i === 0) throw new Error("La red rechazó la transacción. Tu plata no se movió.");
      enCola = envio?.status === "PENDING" || envio?.status === "DUPLICATE";
    }
    await esperar(1000);
    const r = await red.getTransaction(hash).catch(() => undefined);
    if (r?.status === "SUCCESS") return { hash, final: r };
    if (r?.status === "FAILED") {
      throw new ErrorDeContrato("La transacción falló en la red. Tu plata no se movió.", origenDelError(r));
    }
    if (r?.status === "NOT_FOUND" && vence > 0 && Number(r.latestLedgerCloseTime) > vence) {
      throw new NoEntro("La red no llegó a procesar la transacción y ya venció. Tu plata no se movió: podés probar de nuevo.");
    }
  }
  throw new SinConfirmar(hash);
}
