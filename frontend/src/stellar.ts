// Todo lo que habla con Stellar: wallet, lecturas, transacciones y movimientos.
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Horizon,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import contrato from "./contrato.json";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const PASSPHRASE = Networks.TESTNET;
export const EXPLORADOR = "https://stellar.expert/explorer/testnet";
const API_EXPLORADOR = "https://api.stellar.expert/explorer/testnet";

export const CONTRACT_ID: string = contrato.contractId;
/** USDC de Circle en Testnet: código y emisor. */
export const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
export const USDC_ID = USDC.contractId(PASSPHRASE);
/** 1 USDC en su unidad mínima (7 decimales). */
export const UNIDAD = 10_000_000n;
/** Un día de ledgers (~5 s cada uno). */
const LEDGERS_POR_DIA = 17_280;

const server = new rpc.Server(RPC_URL);
const horizon = new Horizon.Server(HORIZON_URL);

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
  hash_prueba?: Uint8Array | null;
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
    sdk.StellarWalletsKit.init({ modules: modulos.defaultModules(), network: tipos.Networks.TESTNET });
    return { Kit: sdk.StellarWalletsKit, Eventos: tipos.KitEventType };
  });
  return kitPromesa;
}

export function iniciarWallet(alCambiar: (direccion: string | undefined) => void) {
  let quitar: (() => void)[] = [];
  let activo = true;
  kit().then(({ Kit, Eventos }) => {
    if (!activo) return;
    quitar = [
      Kit.on(Eventos.STATE_UPDATED, (e) => alCambiar(e.payload.address)),
      Kit.on(Eventos.DISCONNECT, () => alCambiar(undefined)),
    ];
  });
  return () => {
    activo = false;
    quitar.forEach((q) => q());
  };
}

export async function conectar(): Promise<string> {
  const { Kit } = await kit();
  const { address } = await Kit.authModal();
  return address;
}

export async function desconectar() {
  const { Kit } = await kit();
  await Kit.disconnect();
}

async function firmar(xdrSinFirma: string, origen: string): Promise<string> {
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
  terminos: (t: Terminos) =>
    xdr.ScVal.scvMap([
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
  2: "Inquilino, mediador y árbitro tienen que ser cuentas distintas entre sí y de la inmobiliaria y el propietario.",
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

async function leer<T>(contractId: string, metodo: string, ...args: xdr.ScVal[]): Promise<T> {
  const tx = new TransactionBuilder(new Account(LECTOR, "0"), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(metodo, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval) as T;
}

function normalizar(id: number, g: Omit<Garantia, "id"> & { estado: unknown }): Garantia {
  // scValToNative devuelve los enums sin datos como ["Activa"].
  const estado = (Array.isArray(g.estado) ? g.estado[0] : g.estado) as Estado;
  return { ...g, id, estado };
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
  valorActual: (id: number) => leer<bigint>(CONTRACT_ID, "valor_actual", arg.u64(id)),
  retirable: (quien: string) => leer<bigint>(CONTRACT_ID, "retirable", arg.direccion(quien)),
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
  try {
    const c = await horizon.loadAccount(direccion);
    const aceptaUsdc = c.balances.some(
      (b) => "asset_code" in b && b.asset_code === USDC.code && b.asset_issuer === USDC.issuer,
    );
    const xlm = c.balances.find((b) => b.asset_type === "native")?.balance ?? "0";
    return { existe: true, aceptaUsdc, xlm };
  } catch {
    return { existe: false, aceptaUsdc: false, xlm: "0" };
  }
}

export async function friendbot(direccion: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(direccion)}`);
  if (!r.ok) throw new Error("Friendbot no respondió. Probá de nuevo en un rato.");
}

// ---------- Escrituras (firma con la wallet) ----------

async function enviarSoroban<T>(origen: string, op: xdr.Operation): Promise<{ valor: T; hash: string }> {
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
    const c = await horizon.loadAccount(quien);
    const tx = new TransactionBuilder(c, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.changeTrust({ asset: USDC }))
      .setTimeout(60)
      .build();
    const firmada = await firmar(tx.toXDR(), quien);
    const r = await horizon.submitTransaction(TransactionBuilder.fromXDR(firmada, PASSPHRASE));
    return { hash: r.hash };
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
  reclamar: (quien: string, id: number, monto: bigint, prueba: Uint8Array) =>
    llamar(quien, "reclamar", arg.u64(id), arg.i128(monto), arg.hash(prueba)),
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

type RegistroExplorador = { id: string; ts: number; topics: string[]; topicsXdr: string[]; bodyXdr: string };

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
    case "reclamo":
      return { ...base, garantia, motivo: `Reclamo de ${usdc(datos.monto as bigint)} USDC` };
    case "cerrada":
      return { ...base, garantia, motivo: motivo(nativo(2)) };
    case "acuerdo_propuesto":
      return { ...base, garantia, cuenta: nativo(2) as string, motivo: `Propone ${usdc(datos.al_propietario as bigint)} USDC al propietario` };
    default:
      return { ...base, garantia };
  }
}

/**
 * Todo el historial de eventos del contrato, desde la API de Stellar Expert
 * (guarda la historia completa). Si no responde, se usa el RPC, que solo
 * guarda los últimos días.
 */
export async function movimientos(): Promise<{ lista: Movimiento[]; fuente: "explorador" | "rpc" }> {
  if (!CONTRACT_ID) return { lista: [], fuente: "explorador" };
  try {
    const lista: Movimiento[] = [];
    let url: string | null = `${API_EXPLORADOR}/contract/${CONTRACT_ID}/events?order=desc&limit=100`;
    for (let i = 0; url && i < 5; i++) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      const datos = (await r.json()) as {
        _embedded: { records: RegistroExplorador[] };
        _links: { next?: { href: string } };
      };
      const registros = datos._embedded.records;
      for (const e of registros) {
        lista.push(
          aMovimiento(
            e.id,
            e.ts,
            e.topicsXdr.map((t) => xdr.ScVal.fromXDR(t, "base64")),
            xdr.ScVal.fromXDR(e.bodyXdr, "base64"),
            `${EXPLORADOR}/op/${e.id.split("-")[0]}`,
          ),
        );
      }
      url = registros.length === 100 && datos._links.next ? `https://api.stellar.expert${datos._links.next.href}` : null;
    }
    return { lista, fuente: "explorador" };
  } catch {
    const { oldestLedger } = await server.getHealth();
    const r = await server.getEvents({
      startLedger: oldestLedger + 120,
      filters: [{ type: "contract", contractIds: [CONTRACT_ID] }],
      limit: 200,
    });
    const lista = r.events
      .map((e) =>
        aMovimiento(
          e.id,
          Math.floor(new Date(e.ledgerClosedAt).getTime() / 1000),
          e.topic,
          e.value,
          `${EXPLORADOR}/tx/${e.txHash}`,
        ),
      )
      .reverse();
    return { lista, fuente: "rpc" };
  }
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
