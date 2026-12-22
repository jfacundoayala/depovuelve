import { useEffect, useState } from "react";
import {
  CONTRACT_ID,
  EXPLORADOR,
  TOPE_EVENTOS,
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
} from "../stellar";
import { centavos } from "../dominio/vault";
import { MensajeError } from "../ui/MensajeError";

const TIPOS: Record<string, string> = {
  creada: "Garantía creada",
  cancelada: "Garantía cancelada",
  depositada: "Depósito",
  reclamo: "Reclamo",
  disputa: "Disputa: empieza la conciliación",
  arbitraje: "Pasa al árbitro",
  acuerdo_propuesto: "Propuesta de acuerdo",
  cambio_de_fin: "Propuesta de otra fecha de fin",
  fin_descartado: "Propuesta de fecha dada de baja",
  fin_cambiado: "Fecha de fin cambiada",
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
  const [enVault, setEnVault] = useState<bigint>();
  const [totales, setTotales] = useState<Totales>();
  const [cantidad, setCantidad] = useState<number>();
  const [config, setConfig] = useState<Config>();
  const [recibos, setRecibos] = useState<bigint>();
  const [movs, setMovs] = useState<{ lista: Movimiento[]; desde?: number }>();
  const [soloPlata, setSoloPlata] = useState(true);
  const [error, setError] = useState<string>();
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!CONTRACT_ID) return;
    let vivo = true;
    setError(undefined);
    Promise.all([
      lectura.saldoUsdc(CONTRACT_ID),
      lectura.totales(),
      lectura.cantidad(),
      lectura.config(),
      lectura.recibosTotal(),
    ])
      .then(async ([s, t, c, cfg, r]) => {
        const v = cfg.boveda ? await lectura.valorEnVault(cfg.boveda) : undefined;
        if (!vivo) return;
        setEnVault(v);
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
  }, [version, intento]);

  // Lo invertido vive en el vault; lo demás, en el saldo del contrato. Los
  // despliegues que no dejan elegir invierten todo.
  const conBoveda = !!config?.boveda;
  const invertido = totales && (totales.invertido ?? (conBoveda ? totales.en_guarda : 0n));
  const quieto = totales && invertido !== undefined ? totales.en_guarda - invertido : undefined;
  const respaldo = !conBoveda ? saldo : enVault !== undefined && quieto !== undefined ? centavos(enVault) + quieto : undefined;
  // El vault redondea a su favor la última cifra: se tolera menos de un centavo.
  const cuadra =
    saldo !== undefined && quieto !== undefined && saldo >= quieto &&
    (!conBoveda || (enVault !== undefined && invertido !== undefined && centavos(enVault) + 100_000n > invertido));
  const donde = !conBoveda ? "el contrato tiene" : quieto ? "entre el vault y el contrato hay" : "en el vault hay";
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
          <span>{conBoveda ? "Guardado para los inquilinos" : "Saldo del contrato"}</span>
          <strong>{respaldo === undefined ? "…" : `${usdc(respaldo)} USDC`}</strong>
          {conBoveda && enVault !== undefined && quieto !== undefined && (
            <span>
              {usdc(centavos(enVault))} rinden en el vault y {usdc(quieto)} están quietos en el contrato
            </span>
          )}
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
          <strong>{totales ? usdc(centavos(totales.al_inquilino)) : "…"}</strong>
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
          <strong>{totales ? usdc(centavos(totales.rendimiento)) : "…"}</strong>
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
            ? `Las cuentas cierran: ${donde} ${usdc(respaldo ?? 0n)} USDC y las garantías abiertas suman ${usdc(totales.en_guarda)}.`
            : `Atención: ${donde} ${usdc(respaldo ?? 0n)} USDC y debería haber al menos ${usdc(totales.en_guarda)}.`}{" "}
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
            ? "Lo invertido rinde en el vault mientras dura el alquiler, y el rendimiento es del inquilino. En Testnet es simulado: lo pone el admin del vault."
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
      <MensajeError texto={error} alReintentar={() => setIntento((x) => x + 1)} />
      {!movs && !error && <p>Leyendo los eventos del contrato…</p>}
      {movs && (
        <p className="pie-tabla">
          {movs.desde ? (
            <>
              No se pudo leer la historia completa: se muestran los últimos días, desde el {fecha(movs.desde)}. Todo está en{" "}
            </>
          ) : (
            <>
              {movs.lista.length >= TOPE_EVENTOS
                ? `Los últimos ${TOPE_EVENTOS.toLocaleString("es-AR")} movimientos del contrato.`
                : "Toda la historia del contrato, desde su despliegue."}{" "}
              Cada fila abre su transacción en{" "}
            </>
          )}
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
                  {m.monto === undefined ? "" : `${m.monto > 0n ? "+" : ""}${usdc(centavos(m.monto))}`}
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
        ). Fuente de los movimientos: eventos del contrato, de la API de Stellar Expert y del RPC de Soroban.
      </p>
    </section>
  );
}
