import { useEffect, useState } from "react";
import {
  CONTRACT_ID,
  EXPLORADOR,
  USDC_ID,
  corta,
  fecha,
  lectura,
  mensajeDeError,
  movimientos,
  usdc,
  type Config,
  type Movimiento,
  type Totales,
} from "./stellar";

const TIPOS: Record<string, string> = {
  creada: "Garantía creada",
  cancelada: "Garantía cancelada",
  depositada: "Depósito",
  reclamo: "Reclamo",
  disputa: "Disputa: empieza la conciliación",
  arbitraje: "Pasa al árbitro",
  acuerdo_propuesto: "Propuesta de acuerdo",
  pago: "Pago",
  cerrada: "Cierre",
  pago_retenido: "Pago retenido",
  retirado: "Retiro de pago retenido",
};

const MOTIVOS: Record<string, string> = {
  Liberada: "la inmobiliaria la liberó",
  SinReclamo: "nadie reclamó a tiempo",
  NoReclamado: "lo no reclamado",
  ReclamoAceptado: "reclamo aceptado",
  ReclamoFirme: "el inquilino no respondió",
  Acuerdo: "acuerdo entre las partes",
  ActaMediacion: "acta de conciliación",
  Laudo: "laudo del árbitro",
  ArbitroSinDecidir: "el árbitro no decidió a tiempo",
  Tarifa: "tarifa del servicio",
  TarifaDevuelta: "tarifa devuelta",
};

/**
 * Saldo del contrato y todos sus movimientos, cada uno con su link a Stellar
 * Expert. No hace falta wallet: es para cualquiera.
 */
export function Transparencia({ version }: { version: number }) {
  const [saldo, setSaldo] = useState<bigint>();
  const [totales, setTotales] = useState<Totales>();
  const [cantidad, setCantidad] = useState<number>();
  const [config, setConfig] = useState<Config>();
  const [recibos, setRecibos] = useState<bigint>();
  const [movs, setMovs] = useState<{ lista: Movimiento[]; desde?: number }>();
  const [soloPlata, setSoloPlata] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!CONTRACT_ID) return;
    let vivo = true;
    Promise.all([
      lectura.saldoUsdc(CONTRACT_ID),
      lectura.totales(),
      lectura.cantidad(),
      lectura.config(),
      lectura.recibosTotal(),
    ])
      .then(([s, t, c, cfg, r]) => {
        if (!vivo) return;
        setSaldo(s);
        setTotales(t);
        setCantidad(c);
        setConfig(cfg);
        setRecibos(r);
      })
      .catch((e) => vivo && setError(mensajeDeError(e)));
    movimientos()
      .then((m) => vivo && setMovs(m))
      .catch((e) => vivo && setError(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [version]);

  // Con bóveda, lo guardado vive en la bóveda y no en el saldo del contrato.
  const conBoveda = !!config?.boveda;
  const cuadra = saldo !== undefined && totales !== undefined && (conBoveda || saldo >= totales.en_guarda);
  const recibosCuadran = recibos !== undefined && totales !== undefined && recibos === totales.en_guarda;
  const lista = movs?.lista.filter((m) => !soloPlata || m.monto !== undefined);

  return (
    <section>
      <h1>Transparencia</h1>
      <p className="bajada">
        Todo lo que entra y sale del contrato, leído directo de la red. No hace falta conectar nada.
      </p>

      <div className="cifras">
        <div className="cifra principal">
          <span>Saldo del contrato</span>
          <strong>{saldo === undefined ? "…" : `${usdc(saldo)} USDC`}</strong>
          <a href={`${EXPLORADOR}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer">
            {CONTRACT_ID ? corta(CONTRACT_ID) : "sin desplegar"} en Stellar Expert
          </a>
        </div>
        <div className="cifra">
          <span>Depositado en total</span>
          <strong>{totales ? usdc(totales.depositado) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Devuelto a inquilinos</span>
          <strong>{totales ? usdc(totales.al_inquilino) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Pagado a propietarios</span>
          <strong>{totales ? usdc(totales.al_propietario) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Tarifas cobradas</span>
          <strong>{totales ? usdc(totales.tarifas) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Rendimiento para inquilinos</span>
          <strong>{totales ? usdc(totales.rendimiento) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Garantías creadas</span>
          <strong>{cantidad ?? "…"}</strong>
        </div>
      </div>

      {/* Mientras llegan los datos, el mismo párrafo muestra un texto de espera: la página no salta. */}
      {(totales && saldo !== undefined) || !error ? (
        <p className={!totales || saldo === undefined ? "espera" : cuadra ? "ok" : "error"}>
          {!totales || saldo === undefined
            ? "Revisando que las cuentas cierren: el saldo del contrato contra lo que suman las garantías abiertas…"
            : cuadra
            ? `Las cuentas cierran: el contrato tiene ${usdc(saldo)} USDC y las garantías abiertas suman ${usdc(totales.en_guarda)}.`
            : `Atención: el contrato tiene ${usdc(saldo)} USDC y debería tener al menos ${usdc(totales.en_guarda)}.`}{" "}
          {totales &&
            saldo !== undefined &&
            !conBoveda &&
            saldo > totales.en_guarda &&
            `La diferencia (${usdc(saldo - totales.en_guarda)}) son tarifas de garantías que esperan el depósito, pagos retenidos o USDC que alguien mandó directo al contrato.`}
        </p>
      ) : null}
      {recibos === undefined || !totales || !config ? (
        !error && <p className="espera">Contando los recibos rDEPO en circulación para compararlos con lo guardado…</p>
      ) : (
        <p className={recibosCuadran ? "ok" : "error"}>
          {recibosCuadran
            ? `Recibos en circulación: ${usdc(recibos)} rDEPO, igual a lo guardado. Cada inquilino tiene uno por cada USDC que depositó.`
            : `Atención: hay ${usdc(recibos)} rDEPO en circulación y ${usdc(totales.en_guarda)} USDC guardados.`}{" "}
          <a href={`${EXPLORADOR}/contract/${config.recibo}`} target="_blank" rel="noreferrer">
            Ver el recibo
          </a>
        </p>
      )}
      {config && (
        <p className="pie-tabla">
          {conBoveda
            ? "Lo guardado está en una bóveda de rendimiento; el interés es del inquilino."
            : "En Testnet lo guardado queda en el contrato, sin rendimiento: el USDC de Circle no tiene un mercado de préstamo en esta red."}{" "}
          Tesorería:{" "}
          <a href={`${EXPLORADOR}/account/${config.tesoreria}`} target="_blank" rel="noreferrer">
            {corta(config.tesoreria)}
          </a>
          .
        </p>
      )}

      <div className="encabezado-lista">
        <h2>Movimientos</h2>
        <label className="en-linea">
          <input type="checkbox" checked={soloPlata} onChange={(e) => setSoloPlata(e.target.checked)} />
          Solo los que mueven plata
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      {!movs && !error && <p>Leyendo los eventos del contrato…</p>}
      {movs && (
        <p className="pie-tabla">
          Se muestran los movimientos de los últimos días{movs.desde ? `, desde el ${fecha(movs.desde)}` : ""}: el RPC
          de Soroban guarda unos 7 días. La historia completa está en{" "}
          <a href={`${EXPLORADOR}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer">
            Stellar Expert
          </a>
          .
        </p>
      )}
      {lista?.length === 0 && <p className="vacio">Todavía no hay movimientos.</p>}
      {lista && lista.length > 0 && (
        <table className="movimientos">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Qué pasó</th>
              <th>Garantía</th>
              <th>Cuenta</th>
              <th className="numero">USDC</th>
              <th><span className="solo-lector">Transacción</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id}>
                <td>{fecha(m.ts)}</td>
                <td>
                  {TIPOS[m.tipo] ?? m.tipo}
                  {m.motivo && <small> · {MOTIVOS[m.motivo] ?? m.motivo}</small>}
                </td>
                <td>{m.garantia ? `N.º ${m.garantia}` : ""}</td>
                <td>
                  {m.cuenta && (
                    <a href={`${EXPLORADOR}/account/${m.cuenta}`} target="_blank" rel="noreferrer">
                      {corta(m.cuenta)}
                    </a>
                  )}
                </td>
                <td className={`numero ${m.monto === undefined ? "" : m.monto > 0n ? "entra" : "sale"}`}>
                  {m.monto === undefined ? "" : `${m.monto > 0n ? "+" : ""}${usdc(m.monto)}`}
                </td>
                <td>
                  <a href={m.enlace} target="_blank" rel="noreferrer">
                    Ver
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="pie-tabla">
        Token: USDC de Circle en Testnet (
        <a href={`${EXPLORADOR}/contract/${USDC_ID}`} target="_blank" rel="noreferrer">
          {corta(USDC_ID)}
        </a>
        ). Fuente de los movimientos: eventos del contrato en el RPC de Soroban.
      </p>
    </section>
  );
}
