// Quién firma: una billetera (Stellar Wallets Kit, cargado aparte) o, para
// probar sin instalar nada, una clave de Testnet guardada en el navegador.
import { Asset, BASE_FEE, Keypair, Operation, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk/base";
import { PASSPHRASE, UNIDAD, USDC, horizonGet, server, type CaminoHorizon } from "./config";
import { VALIDEZ, mandar } from "./envio";
import { cuenta, friendbot, lectura } from "./lecturas";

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

/** Una clave secreta con su dígito de control correcto. */
export const esSecretoValido = (s: string) => StrKey.isValidEd25519SecretSeed(s);
export const nuevoSecreto = () => Keypair.random().secret();

/** El camino más barato del DEX para recibir `monto` de un activo pagando con XLM. */
async function caminoDex(activo: Asset, monto: string): Promise<CaminoHorizon> {
  const q = new URLSearchParams({
    source_assets: "native",
    destination_asset_type: "credit_alphanum4",
    destination_asset_code: activo.code,
    destination_asset_issuer: activo.issuer!,
    destination_amount: monto,
  });
  const caminos = await horizonGet<{ _embedded: { records: CaminoHorizon[] } }>(`/paths/strict-receive?${q}`);
  const camino = caminos?._embedded.records[0];
  if (!camino) throw new Error("El DEX de Testnet no tiene USDC para vender ahora. Probá en un rato.");
  return camino;
}

async function pagoPorDex(quien: string, activo: Asset, monto: string): Promise<xdr.Operation> {
  const camino = await caminoDex(activo, monto);
  return Operation.pathPaymentStrictReceive({
    sendAsset: Asset.native(),
    sendMax: (Number(camino.source_amount) * 1.1).toFixed(7),
    destination: quien,
    destAsset: activo,
    destAmount: monto,
    path: camino.path.map((a) => (a.asset_type === "native" ? Asset.native() : new Asset(a.asset_code!, a.asset_issuer!))),
  });
}

/** Cuántos XLM cuesta hoy en el DEX. */
export const precioEnXlm = async (activo: Asset, monto: string) => Number((await caminoDex(activo, monto)).source_amount);

/**
 * Compra un activo con XLM y, en la misma transacción, acepta tenerlo. Si la
 * cuenta no existe, antes la crea Friendbot.
 */
export async function comprarActivo(quien: string, activo: Asset, monto: string): Promise<{ hash: string }> {
  if (!(await cuenta(quien)).existe) await friendbot(quien);
  const pago = await pagoPorDex(quien, activo, monto);
  const tx = new TransactionBuilder(await server.getAccount(quien), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: activo }))
    .addOperation(pago)
    .setTimeout(VALIDEZ)
    .build();
  return mandar(await firmar(tx.toXDR(), quien));
}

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
    ops.push(await pagoPorDex(quien, USDC, usdcQueNecesita));
  }
  if (ops.length === 0) return;
  const tx = new TransactionBuilder(await server.getAccount(quien), { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  ops.forEach((op) => tx.addOperation(op));
  const firmada = tx.setTimeout(VALIDEZ).build();
  firmada.sign(kp);
  await mandar(firmada.toXDR());
}

/** Firma con la clave local, si es de esa cuenta, o con la billetera. */
export async function firmar(xdrSinFirma: string, origen: string): Promise<string> {
  if (firmanteLocal && firmanteLocal.publicKey() === origen) {
    const tx = TransactionBuilder.fromXDR(xdrSinFirma, PASSPHRASE);
    tx.sign(firmanteLocal);
    return tx.toXDR();
  }
  const { Kit } = await kit();
  const { signedTxXdr } = await Kit.signTransaction(xdrSinFirma, { networkPassphrase: PASSPHRASE, address: origen });
  return signedTxXdr;
}
