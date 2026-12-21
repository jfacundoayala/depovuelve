// Todo lo que habla con Stellar: wallet, lecturas, transacciones y movimientos.
// Solo la base y el cliente RPC del SDK: el cliente de Horizon pesa y acá alcanza
// con dos lecturas por fetch.
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk/base";
import * as rpc from "@stellar/stellar-sdk/rpc";
import { Buffer } from "buffer";
import contrato from "./contrato.json";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const PASSPHRASE = Networks.TESTNET;
export const EXPLORADOR = "https://stellar.expert/explorer/testnet";

export const CONTRACT_ID: string = contrato.contractId;
/** USDC de Circle en Testnet: código y emisor. */
const EMISOR_USDC = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC = new Asset("USDC", EMISOR_USDC);
export const USDC_ID = USDC.contractId(PASSPHRASE);
/** 1 USDC en su unidad mínima (7 decimales). */
export const UNIDAD = 10_000_000n;
/** Un día de ledgers (~5 s cada uno). */
const LEDGERS_POR_DIA = 17_280;

const server = new rpc.Server(RPC_URL);

type CuentaHorizon = { balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[] };
type CaminoHorizon = { source_amount: string; path: { asset_type: string; asset_code?: string; asset_issuer?: string }[] };

/** Lectura simple de Horizon. Devuelve null si no existe (404). */
async function horizonGet<T>(ruta: string): Promise<T | null> {
  const r = await fetch(HORIZON_URL + ruta);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Horizon no respondió. Probá de nuevo en un rato.");
  return (await r.json()) as T;
}

/** Manda una transacción clásica ya firmada por el RPC y espera el resultado. */
async function enviarClasica(firmada: string): Promise<{ hash: string }> {
  const envio = await server.sendTransaction(TransactionBuilder.fromXDR(firmada, PASSPHRASE));
  if (envio.status === "ERROR") throw new Error("La red rechazó la transacción.");
  const final = await server.pollTransaction(envio.hash, { attempts: 30 });
  if (final.status !== "SUCCESS") throw new Error("La transacción falló en la red.");
  return { hash: envio.hash };
}

// ---------- Tipos del contrato ----------

export type Estado = "Creada" | "Activa" | "Reclamada" | "EnMediacion" | "EnArbitraje" | "Cerrada" | "Cancelada";
export type Plazos = { reclamo: bigint; respuesta: bigint; mediacion: bigint; arbitraje: bigint };
export type Terminos = {
  propietario: string;
  inquilino: string;
  mediador: string;
  arbitro: string;
  monto: bigint;
  fin: bigint;
  plazos: Plazos;
  hash_contrato: Uint8Array;
  /** Huella del acta de entrada: el estado del inmueble al empezar. */
  acta_entrada: Uint8Array;
};
/** Lo único que se puede descontar del depósito. */
export type Concepto = "RentaImpaga" | "Servicios" | "Danos" | "Limpieza";
export const CONCEPTOS: Record<Concepto, string> = {
  RentaImpaga: "Renta impaga",
  Servicios: "Servicios impagos (agua, luz)",
  Danos: "Daños mayores al desgaste normal",
  Limpieza: "Limpieza según el acta de entrada",
};
export type Rubro = { concepto: Concepto; monto: bigint; prueba: Uint8Array };
/** Historial público de una cuenta: solo garantías cerradas. */
export type Historial = {
  como_inquilino: number;
  devueltas_completas: number;
  como_dueno: number;
  con_reclamo: number;
  disputas: number;
};
export type Garantia = {
  id: number;
  /** La inmobiliaria (o el propietario, si alquila directo). */
  administra: string;
  terminos: Terminos;
  estado: Estado;
  tarifa: bigint;
  saldo: bigint;
  cuotas: bigint;
  reclamado: bigint;
  /** El reclamo, rubro por rubro. */
  rubros: Rubro[];
  reclamo_en: bigint;
  mediacion_en: bigint;
  arbitraje_en: bigint;
  al_propietario: bigint;
  al_inquilino: bigint;
  rendimiento: bigint;
  hash_cierre?: Uint8Array | null;
};
export type Config = {
  token: string;
  tesoreria: string;
  tarifa: bigint;
  min_plazo: bigint;
  recibo: string;
  boveda?: string | null;
};
export type Acuerdo = { por: string; al_propietario: bigint; hash: Uint8Array };
/** Otra fecha de fin, que vale si la firma la otra parte. */
export type FinPropuesto = { por: string; fin: bigint };
export type Totales = {
  depositado: bigint;
  al_inquilino: bigint;
  al_propietario: bigint;
  en_guarda: bigint;
  tarifas: bigint;
  rendimiento: bigint;
};

// ---------- Wallet (Stellar Wallets Kit, cargado aparte) ----------

let kitPromesa: Promise<{
  Kit: typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;
  Eventos: typeof import("@creit.tech/stellar-wallets-kit/types").KitEventType;
}> | null = null;

function kit() {
  kitPromesa ??= Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/modules/utils"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]).then(([sdk, modulos, tipos]) => {
    sdk.StellarWalletsKit.init({
      modules: modulos.defaultModules(),
      network: tipos.Networks.TESTNET,
      // El selector de billeteras, con los colores y la letra de la web.
      theme: {
        ...tipos.SwkAppLightTheme,
        background: "#ffffff",
        "background-secondary": "#f3f6f7",
        "foreground-strong": "#15202b",
        foreground: "#15202b",
        "foreground-secondary": "#53626d",
        primary: "#0e5663",
        border: "#d9e0e4",
        "border-radius": "14px",
        "font-family": '"Figtree Variable", "Segoe UI", sans-serif',
      },
    });
    return { Kit: sdk.StellarWalletsKit, Eventos: tipos.KitEventType };
  });
  return kitPromesa;
}

/** Quien escucha los cambios de cuenta, y si ya se enganchó al kit. */
let avisar: ((direccion: string | undefined) => void) | undefined;
let escuchando: Promise<void> | null = null;
let quitarEscuchas: (() => void)[] = [];

function escucharKit() {
  escuchando ??= kit().then(({ Kit, Eventos }) => {
    quitarEscuchas = [
      Kit.on(Eventos.STATE_UPDATED, (e) => avisar?.(e.payload.address)),
      Kit.on(Eventos.DISCONNECT, () => avisar?.(undefined)),
    ];
  });
  return escuchando;
}

/**
 * Engancha la web a la wallet. El kit pesa: se carga solo si quedó una sesión
 * abierta de una visita anterior; si no, recién cuando alguien toca "Conectar".
 */
export function iniciarWallet(alCambiar: (direccion: string | undefined) => void) {
  avisar = alCambiar;
  if (localStorage.getItem("@StellarWalletsKit/activeAddress")) void escucharKit();
  return () => {
    avisar = undefined;
    quitarEscuchas.forEach((q) => q());
    quitarEscuchas = [];
    escuchando = null;
  };
}

export async function conectar(): Promise<string> {
  await escucharKit();
  const { Kit } = await kit();
  const { address } = await Kit.authModal();
  return address;
}

export async function desconectar() {
  const { Kit } = await kit();
  await Kit.disconnect();
}

// ---------- Probar sin billetera: firma con claves de Testnet del navegador ----------

let firmanteLocal: Keypair | undefined;

/** Con una clave, las transacciones de esa cuenta se firman acá, sin wallet. */
export function usarFirmaLocal(secreto?: string) {
  firmanteLocal = secreto ? Keypair.fromSecret(secreto) : undefined;
}

/** ¿Se está usando una cuenta de prueba del navegador? */
export const enPrueba = () => firmanteLocal !== undefined;

export const direccionDe = (secreto: string) => Keypair.fromSecret(secreto).publicKey();

export const nuevoSecreto = () => Keypair.random().secret();

/**
 * Deja lista una cuenta de prueba: XLM de Friendbot y, si se pide, la línea de
 * confianza de USDC y USDC comprado con XLM en el DEX de Testnet. Si la cuenta
 * ya estaba lista, no hace nada.
 */
export async function prepararCuentaDemo(secreto: string, usdcQueNecesita?: string) {
  const kp = Keypair.fromSecret(secreto);
  const quien = kp.publicKey();
  let c = await cuenta(quien);
  if (!c.existe) {
    await friendbot(quien);
    c = await cuenta(quien);
  }
  if (!usdcQueNecesita) return;
  const ops: xdr.Operation[] = [];
  if (!c.aceptaUsdc) ops.push(Operation.changeTrust({ asset: USDC }));
  const tiene = c.aceptaUsdc ? await lectura.saldoUsdc(quien) : 0n;
  if (tiene < BigInt(usdcQueNecesita) * UNIDAD) {
    const q = new URLSearchParams({
      source_assets: "native",
      destination_asset_type: "credit_alphanum4",
      destination_asset_code: USDC.code,
      destination_asset_issuer: EMISOR_USDC,
      destination_amount: usdcQueNecesita,
    });
    const caminos = await horizonGet<{ _embedded: { records: CaminoHorizon[] } }>(`/paths/strict-receive?${q}`);
    const camino = caminos?._embedded.records[0];
    if (!camino) throw new Error("El DEX de Testnet no tiene USDC para vender ahora. Probá en un rato.");
    ops.push(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: (Number(camino.source_amount) * 1.1).toFixed(7),
        destination: quien,
        destAsset: USDC,
        destAmount: usdcQueNecesita,
        path: camino.path.map((a) =>
          a.asset_type === "native" ? Asset.native() : new Asset(a.asset_code!, a.asset_issuer!),
        ),
      }),
    );
  }
  if (ops.length === 0) return;
  const tx = new TransactionBuilder(await server.getAccount(quien), { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  ops.forEach((op) => tx.addOperation(op));
  const firmada = tx.setTimeout(60).build();
  firmada.sign(kp);
  await enviarClasica(firmada.toXDR());
}

async function firmar(xdrSinFirma: string, origen: string): Promise<string> {
  if (firmanteLocal && firmanteLocal.publicKey() === origen) {
    const tx = TransactionBuilder.fromXDR(xdrSinFirma, PASSPHRASE);
    tx.sign(firmanteLocal);
    return tx.toXDR();
  }
  const { Kit } = await kit();
  const { signedTxXdr } = await Kit.signTransaction(xdrSinFirma, { networkPassphrase: PASSPHRASE, address: origen });
  return signedTxXdr;
}

// ---------- Argumentos ----------

export const arg = {
  direccion: (a: string) => new Address(a).toScVal(),
  i128: (n: bigint) => nativeToScVal(n, { type: "i128" }),
  u32: (n: number) => nativeToScVal(n, { type: "u32" }),
  u64: (n: bigint | number) => nativeToScVal(BigInt(n), { type: "u64" }),
  hash: (b: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b)),
  rubros: (rs: Rubro[]) =>
    xdr.ScVal.scvVec(
      rs.map((r) =>
        xdr.ScVal.scvMap([
          entrada("concepto", xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(r.concepto)])),
          entrada("monto", arg.i128(r.monto)),
          entrada("prueba", arg.hash(r.prueba)),
        ]),
      ),
    ),
  terminos: (t: Terminos) =>
    xdr.ScVal.scvMap([
      entrada("acta_entrada", arg.hash(t.acta_entrada)),
      entrada("arbitro", arg.direccion(t.arbitro)),
      entrada("fin", arg.u64(t.fin)),
      entrada("hash_contrato", arg.hash(t.hash_contrato)),
      entrada("inquilino", arg.direccion(t.inquilino)),
      entrada("mediador", arg.direccion(t.mediador)),
      entrada("monto", arg.i128(t.monto)),
      entrada(
        "plazos",
        xdr.ScVal.scvMap([
          entrada("arbitraje", arg.u64(t.plazos.arbitraje)),
          entrada("mediacion", arg.u64(t.plazos.mediacion)),
          entrada("reclamo", arg.u64(t.plazos.reclamo)),
          entrada("respuesta", arg.u64(t.plazos.respuesta)),
        ]),
      ),
      entrada("propietario", arg.direccion(t.propietario)),
    ]),
};

/** Los structs de Soroban viajan como mapas con las claves en orden alfabético. */
function entrada(clave: string, valor: xdr.ScVal) {
  return new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(clave), val: valor });
}

// ---------- Errores legibles ----------

const ERRORES: Record<number, string> = {
  1: "El monto no es válido.",
  2: "Inquilino, conciliador y árbitro tienen que ser cuentas distintas entre sí y de la inmobiliaria y el propietario.",
  3: "Algún plazo es más corto que el mínimo de este contrato o pasa de un año.",
  4: "La fecha de fin no es válida (ya pasó o está a más de 10 años).",
  5: "Esa garantía no existe.",
  6: "La garantía no está en el estado que necesita esta acción.",
  7: "Los términos no coinciden con los que cargó la inmobiliaria.",
  8: "Todavía no terminó el alquiler.",
  9: "El plazo para esta acción ya venció.",
  10: "Todavía corre el plazo: esta acción se habilita cuando venza.",
  11: "El reclamo no puede superar lo que hay guardado.",
  12: "El reparto no puede darle al propietario más de lo reclamado.",
  13: "Falta la huella del documento.",
  14: "No hay nada para retirar.",
  15: "Esa cuenta no es parte de esta garantía.",
  16: "No hay una propuesta de acuerdo abierta.",
  17: "La propuesta cambió: revisá el monto y el documento.",
  18: "La propuesta es de tu lado: la tiene que aceptar la otra parte.",
  19: "La tarifa del contrato no es válida.",
  20: "El reclamo tiene que tener entre 1 y 10 rubros, cada uno con su propia prueba.",
  21: "Ninguna parte puede ser el propio contrato ni el recibo.",
  22: "La bóveda no aceptó el depósito.",
  23: "La cuenta está congelada por el emisor del USDC: solo puede cobrar en ella misma.",
  24: "El contrato no tiene su configuración. Avisá al equipo de DepoVuelve.",
  101: "El monto tiene que ser mayor que cero.",
  102: "No tenés esa cantidad de shares invertidas.",
  103: "El vault rechazó la operación. Tu plata no se movió.",
  104: "El vault no responde. Tu plata no se movió.",
  105: "Lo mínimo es 1 share. Poné un poco más, o retirá todo.",
  201: "El monto tiene que ser mayor que cero.",
  202: "Esa cuenta no tiene tantas shares en el vault.",
  203: "El vault no tiene depósitos que puedan rendir: primero alguien tiene que invertir.",
  204: "El porcentaje tiene que estar entre 1 y 100.",
  205: "Lo mínimo es 1 share. Poné un poco más, o retirá todo.",
};

export function mensajeDeError(e: unknown): string {
  const texto =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e !== null && "message" in e
        ? String((e as { message: unknown }).message)
        : String(e);
  if (!texto || texto === "[object Object]") return "La wallet no respondió. Revisá que esté desbloqueada.";
  const m = texto.match(/Error\(Contract, #(\d+)\)/);
  if (m && ERRORES[Number(m[1])]) return ERRORES[Number(m[1])];
  if (/reject|declin|cancel|denied/i.test(texto)) return "Cancelaste la firma en la wallet.";
  if (/trustline|Error\(Contract, #13\)/i.test(texto)) return "Tu cuenta todavía no acepta USDC.";
  if (/balance|underfunded|insufficient|resulting balance/i.test(texto)) return "No te alcanza el saldo.";
  if (/allowance/i.test(texto)) return "Falta aprobar al contrato por el monto (paso 1).";
  if (/not found|404/i.test(texto) && /account/i.test(texto))
    return "Tu cuenta no existe en Testnet. Activala con Friendbot primero.";
  return "Algo salió mal. " + texto.slice(0, 160);
}

// ---------- Lecturas (simulación, sin firmar) ----------

/** Cuenta que existe en Testnet, solo para simular lecturas. No firma nada. */
const LECTOR: string = contrato.lector;

export async function leer<T>(contractId: string, metodo: string, ...args: xdr.ScVal[]): Promise<T> {
  const tx = new TransactionBuilder(new Account(LECTOR, "0"), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(metodo, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval) as T;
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
  config: () => (configPromesa ??= leer<Config>(CONTRACT_ID, "config")),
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

/** Estado de la cuenta en la red clásica: si existe y si acepta USDC. */
export async function cuenta(direccion: string): Promise<{ existe: boolean; aceptaUsdc: boolean; xlm: string }> {
  const c = await horizonGet<CuentaHorizon>(`/accounts/${encodeURIComponent(direccion)}`).catch(() => null);
  if (!c) return { existe: false, aceptaUsdc: false, xlm: "0" };
  const aceptaUsdc = c.balances.some((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
  const xlm = c.balances.find((b) => b.asset_type === "native")?.balance ?? "0";
  return { existe: true, aceptaUsdc, xlm };
}

export async function friendbot(direccion: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(direccion)}`);
  if (!r.ok) throw new Error("Friendbot no respondió. Probá de nuevo en un rato.");
}

// ---------- Escrituras (firma con la wallet) ----------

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

// ---------- Movimientos para la página de transparencia ----------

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
const HORIZON = "https://horizon-testnet.stellar.org";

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
  const r = await fetch(`${HORIZON}/operations/${op}`);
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

// ---------- Formato ----------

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
