// La red, los contratos y los clientes. Solo la base y el cliente RPC del SDK:
// el de Horizon pesa y acá alcanza con dos lecturas por fetch.
import { Asset, Networks, TransactionBuilder } from "@stellar/stellar-sdk/base";
import * as rpc from "@stellar/stellar-sdk/rpc";
import contrato from "../contrato.json";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const PASSPHRASE = Networks.TESTNET;
export const EXPLORADOR = "https://stellar.expert/explorer/testnet";

export const CONTRACT_ID: string = contrato.contractId;
/** USDC de Circle en Testnet: código y emisor. */
export const EMISOR_USDC = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC = new Asset("USDC", EMISOR_USDC);
export const USDC_ID = USDC.contractId(PASSPHRASE);
/** 1 USDC en su unidad mínima (7 decimales). */
export const UNIDAD = 10_000_000n;
/** Un día de ledgers (~5 s cada uno). */
export const LEDGERS_POR_DIA = 17_280;

export const server = new rpc.Server(RPC_URL);

export type CuentaHorizon = { balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[] };
export type CaminoHorizon = { source_amount: string; path: { asset_type: string; asset_code?: string; asset_issuer?: string }[] };

/** Lectura simple de Horizon. Devuelve null si no existe (404). */
export async function horizonGet<T>(ruta: string): Promise<T | null> {
  const r = await fetch(HORIZON_URL + ruta);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Horizon no respondió. Probá de nuevo en un rato.");
  return (await r.json()) as T;
}

/** Manda una transacción clásica ya firmada por el RPC y espera el resultado. */
export async function enviarClasica(firmada: string): Promise<{ hash: string }> {
  const envio = await server.sendTransaction(TransactionBuilder.fromXDR(firmada, PASSPHRASE));
  if (envio.status === "ERROR") throw new Error("La red rechazó la transacción.");
  const final = await server.pollTransaction(envio.hash, { attempts: 30 });
  if (final.status !== "SUCCESS") throw new Error("La transacción falló en la red.");
  return { hash: envio.hash };
}
