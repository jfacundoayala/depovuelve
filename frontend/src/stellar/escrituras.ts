// Transacciones: se arman, se simulan, se firman, se mandan y se espera el resultado.
import { BASE_FEE, Contract, Operation, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { arg } from "./argumentos";
import { firmar } from "./billetera";
import { CONTRACT_ID, LEDGERS_POR_DIA, PASSPHRASE, USDC, USDC_ID, enviarClasica, server } from "./config";
import { lectura } from "./lecturas";
import type { Acuerdo, Garantia, Rubro, Terminos } from "./tipos";

export async function enviarSoroban<T>(origen: string, op: xdr.Operation): Promise<{ valor: T; hash: string }> {
  const c = await server.getAccount(origen);
  const borrador = new TransactionBuilder(c, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(60)
    .build();
  const tx = await server.prepareTransaction(borrador);
  const firmada = await firmar(tx.toXDR(), origen);
  const envio = await server.sendTransaction(TransactionBuilder.fromXDR(firmada, PASSPHRASE));
  if (envio.status === "ERROR") throw new Error("La red rechazó la transacción.");
  const final = await server.pollTransaction(envio.hash, { attempts: 30 });
  if (final.status !== "SUCCESS") throw new Error("La transacción falló en la red.");
  const valor = final.returnValue ? (scValToNative(final.returnValue) as T) : (undefined as T);
  return { valor, hash: envio.hash };
}

const llamar = <T = void>(origen: string, metodo: string, ...args: xdr.ScVal[]) =>
  enviarSoroban<T>(origen, new Contract(CONTRACT_ID).call(metodo, ...args));

export const accion = {
  /** Agrega la línea de confianza de USDC a la cuenta (operación clásica). */
  aceptarUsdc: async (quien: string) => {
    const c = await server.getAccount(quien);
    const tx = new TransactionBuilder(c, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.changeTrust({ asset: USDC }))
      .setTimeout(60)
      .build();
    const firmada = await firmar(tx.toXDR(), quien);
    return enviarClasica(firmada);
  },
  /** La inmobiliaria crea la garantía. Antes aprueba al contrato por la tarifa. */
  crear: (administra: string, t: Terminos) =>
    llamar<bigint>(administra, "crear", arg.direccion(administra), arg.terminos(t)),
  cancelar: (quien: string, id: number) => llamar(quien, "cancelar", arg.u64(id)),
  /**
   * Paso 1 de cada cobro: quien paga aprueba al contrato en el token USDC por
   * el monto exacto. El permiso vence en un día si no se usa.
   */
  aprobar: async (quien: string, monto: bigint) => {
    const vence = (await lectura.ledger()) + LEDGERS_POR_DIA;
    return enviarSoroban(
      quien,
      new Contract(USDC_ID).call(
        "approve",
        arg.direccion(quien),
        arg.direccion(CONTRACT_ID),
        arg.i128(monto),
        arg.u32(vence),
      ),
    );
  },
  /** Paso 2: el contrato cobra con transfer_from. */
  depositar: (inquilino: string, g: Garantia) =>
    llamar(inquilino, "depositar", arg.u64(g.id), arg.terminos(g.terminos)),
  liberar: (quien: string, id: number) => llamar(quien, "liberar", arg.u64(id)),
  /** Salida anticipada o prórroga: una parte propone la fecha y la otra la firma. */
  proponerFin: (quien: string, id: number, fin: bigint) =>
    llamar(quien, "proponer_fin", arg.u64(id), arg.direccion(quien), arg.u64(fin)),
  aceptarFin: (quien: string, id: number, fin: bigint) =>
    llamar(quien, "aceptar_fin", arg.u64(id), arg.direccion(quien), arg.u64(fin)),
  /** Da de baja la propuesta de fecha: la retira quien la hizo o la rechaza la otra parte. */
  cancelarFin: (quien: string, id: number) => llamar(quien, "cancelar_fin", arg.u64(id), arg.direccion(quien)),
  reclamar: (quien: string, id: number, rubros: Rubro[]) => llamar(quien, "reclamar", arg.u64(id), arg.rubros(rubros)),
  aceptarReclamo: (quien: string, id: number) => llamar(quien, "aceptar_reclamo", arg.u64(id)),
  disputar: (quien: string, id: number) => llamar(quien, "disputar", arg.u64(id)),
  proponerAcuerdo: (quien: string, id: number, alPropietario: bigint, doc: Uint8Array) =>
    llamar(quien, "proponer_acuerdo", arg.u64(id), arg.direccion(quien), arg.i128(alPropietario), arg.hash(doc)),
  aceptarAcuerdo: (quien: string, id: number, a: Acuerdo) =>
    llamar(quien, "aceptar_acuerdo", arg.u64(id), arg.direccion(quien), arg.i128(a.al_propietario), arg.hash(a.hash)),
  registrarActa: (quien: string, id: number, alPropietario: bigint, acta: Uint8Array) =>
    llamar(quien, "registrar_acta", arg.u64(id), arg.i128(alPropietario), arg.hash(acta)),
  sinAcuerdo: (quien: string, id: number, acta: Uint8Array) => llamar(quien, "sin_acuerdo", arg.u64(id), arg.hash(acta)),
  pasarAArbitraje: (quien: string, id: number) => llamar(quien, "pasar_a_arbitraje", arg.u64(id)),
  laudar: (quien: string, id: number, alPropietario: bigint, laudo: Uint8Array) =>
    llamar(quien, "laudar", arg.u64(id), arg.i128(alPropietario), arg.hash(laudo)),
  devolverSinReclamo: (quien: string, id: number) => llamar(quien, "devolver_sin_reclamo", arg.u64(id)),
  ejecutarReclamoFirme: (quien: string, id: number) => llamar(quien, "ejecutar_reclamo_firme", arg.u64(id)),
  liquidarSinLaudo: (quien: string, id: number) => llamar(quien, "liquidar_sin_laudo", arg.u64(id)),
  retirar: (quien: string) => llamar<bigint>(quien, "retirar", arg.direccion(quien), arg.direccion(quien)),
};
