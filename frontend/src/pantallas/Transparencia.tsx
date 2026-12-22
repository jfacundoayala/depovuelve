import { Check } from "lucide-react";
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
import { CabeceraNoche } from "../ui/CabeceraNoche";
import { LibroDeMovimientos } from "../ui/LibroDeMovimientos";
import { MensajeError } from "../ui/MensajeError";
import { RepartoTotal } from "../ui/RepartoTotal";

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
  const todoCierra = cuadra && recibosCuadran;
  const revisado = totales !== undefined && saldo !== undefined && recibos !== undefined;
  const lista = movs?.lista.filter((m) => !soloPlata || m.monto !== undefined);

  return (
    <section>
      <CabeceraNoche
        meses={9}
        cifras={[
          ["Depositado en total", totales ? usdc(totales.depositado) : "…"],
          ["Rindió para inquilinos", totales ? usdc(centavos(totales.rendimiento)) : "…"],
          ["Tarifas cobradas", totales ? usdc(totales.tarifas) : "…"],
          ["Garantías creadas", cantidad === undefined ? "…" : String(cantidad)],
        ]}
      >
        <div className="relative mx-auto grid max-w-[74rem] items-center gap-x-12 px-6 pt-12 pb-16 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pt-16 lg:pb-52">
          <div className="min-w-0 pb-10 lg:pb-0">
            <h1 className="cifra-grande text-[clamp(2.4rem,4.4vw,3.6rem)]! leading-[1]! tracking-[-0.045em]!">Transparencia</h1>
            <p className="mt-4 max-w-[44ch] text-xl text-[#d5e2e4]">
              Todo lo que entra y sale del contrato, leído directo de la red. No hace falta conectar nada.
            </p>
            <p className="mt-9">
              <span className="block text-[#d5e2e4]">{conBoveda ? "Guardado para los inquilinos" : "Saldo del contrato"}</span>
              <span className="cifra-grande mt-2 -ml-1 block text-[clamp(3.4rem,9vw,6.6rem)] whitespace-nowrap text-luz">
                {respaldo === undefined ? "…" : usdc(respaldo)}
                <span className="ml-3 text-[0.36em] font-normal tracking-[-0.02em]">USDC</span>
              </span>
            </p>
            <p className="mt-4 text-[#d5e2e4]">
              {conBoveda && enVault !== undefined && quieto !== undefined && (
                <span className="block">
                  {usdc(centavos(enVault))} rinden en el vault y {usdc(quieto)} están quietos en el contrato
                </span>
              )}
              <a href={`${EXPLORADOR}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer">
                {CONTRACT_ID ? corta(CONTRACT_ID) : "sin desplegar"} en Stellar Expert
              </a>
            </p>
          </div>

          <div className="rounded-[18px] bg-white p-6 text-tinta">
            <h2 className="mt-0! mb-0! flex items-center gap-2.5 text-2xl!">
              {revisado && todoCierra && (
                <span className="grid size-8 flex-none place-items-center rounded-full bg-petroleo text-white" aria-hidden>
                  <Check size={19} strokeWidth={2.8} />
                </span>
              )}
              {revisado ? (todoCierra ? "Las cuentas cierran" : "Las cuentas no cierran") : error ? "No se pudieron leer los saldos" : "Revisando las cuentas…"}
            </h2>
            <p className="mt-2 text-suave">Tres lecturas distintas que tienen que coincidir.</p>
            <dl className="mt-4 gap-y-0! text-base!">
              {([
                [!conBoveda ? "Hay en el contrato" : quieto ? "Hay en vault y contrato" : "Hay en el vault", respaldo, "USDC"],
                ["Garantías abiertas", totales?.en_guarda, "USDC"],
                ["Recibos en circulación", recibos, "rDEPO"],
              ] as const).map(([que, cuanto, unidad]) => (
                <div key={que} className="col-span-2 flex justify-between gap-3 border-t border-linea py-2.5">
                  <dt>{que}</dt>
                  <dd className="font-semibold">
                    {cuanto === undefined ? "…" : usdc(cuanto)} <span className="font-normal text-suave">{unidad}</span>
                  </dd>
                </div>
              ))}
            </dl>
            {revisado && !cuadra && (
              <p className="error mt-2">
                Atención: {donde} {usdc(respaldo ?? 0n)} USDC y debería haber al menos {usdc(totales.en_guarda)}.
              </p>
            )}
            {revisado && !recibosCuadran && (
              <p className="error mt-2">
                Atención: hay {usdc(recibos)} rDEPO en circulación y {usdc(totales.en_guarda)} USDC guardados.
              </p>
            )}
            {revisado && !conBoveda && saldo > totales.en_guarda && (
              <p className="mt-2 text-[0.95rem] text-suave">
                La diferencia ({usdc(saldo - totales.en_guarda)}) son tarifas de garantías que esperan el depósito, pagos retenidos o USDC que alguien mandó directo al contrato.
              </p>
            )}
            <p className="mt-2 text-[0.95rem] text-suave">
              Cada inquilino tiene un recibo por cada USDC que depositó.{" "}
              {config && (
                <a href={`${EXPLORADOR}/contract/${config.recibo}`} target="_blank" rel="noreferrer">
                  Ver el recibo
                </a>
              )}
            </p>
          </div>
        </div>
      </CabeceraNoche>

      <h2 className="mt-14! mb-0! md:mt-18!">A dónde fue cada USDC que entró</h2>
      {totales ? <RepartoTotal t={totales} /> : !error && <p className="espera mt-3 min-h-72">Leyendo los totales del contrato…</p>}
      {config && (
        <p className="pie-tabla mt-8! border-t border-linea pt-4">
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

      <div className="encabezado-lista mt-14 md:mt-18">
        <h2 className="mt-0! mb-0!">Movimientos</h2>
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
              «Ver» abre cada transacción en{" "}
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
        <LibroDeMovimientos
          lista={lista}
          cortada={!!movs?.desde || (movs?.lista.length ?? 0) >= TOPE_EVENTOS}
          nombre={(m) => ({ que: TIPOS[m.tipo] ?? m.tipo, motivo: m.motivo && (MOTIVOS[m.motivo] ?? m.motivo) })}
        />
      )}
      <p className="pie-tabla mt-6!">
        Token: USDC de Circle en Testnet (
        <a href={`${EXPLORADOR}/contract/${USDC_ID}`} target="_blank" rel="noreferrer">
          {corta(USDC_ID)}
        </a>
        ). Fuente de los movimientos: eventos del contrato, de la API de Stellar Expert y del RPC de Soroban.
      </p>
    </section>
  );
}
