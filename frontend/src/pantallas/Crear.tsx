import { ArrowLeft, Check, FileText, Handshake, House, KeyRound, Scale, ScrollText, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { StrKey } from "@stellar/stellar-sdk/base";
import {
  accion,
  aNumero,
  aUnidad,
  duracion,
  EXPLORADOR,
  hex,
  huella,
  lectura,
  mensajeDeError,
  plazoEnPalabras,
  usdc,
  usdcExacto,
  type Config,
  type Terminos,
} from "../stellar";
import { HistorialDe } from "../ui/Historial";
import { MensajeError } from "../ui/MensajeError";
import { ResumenGarantia } from "../ui/ResumenGarantia";
import { documentoDeEjemplo, type RolDemo } from "../dominio/demo";
import { enColones, notaCambio, tipoDeCambio, type TipoDeCambio } from "../dominio/cambio";

type Unidad = "minutos" | "dias";
const SEG: Record<Unidad, number> = { minutos: 60, dias: 86_400 };
/** Prescripción de las acciones del arrendamiento: un año (art. 120, Ley 7527). */
const UN_ANO = 365 * 86_400;

type Plazos = { fin: string; reclamo: string; respuesta: string; mediacion: string; arbitraje: string };
const PRESETS: Record<Unidad, Plazos> = {
  // Para recorrer un caso entero en un rato.
  minutos: { fin: "10", reclamo: "5", respuesta: "5", mediacion: "5", arbitraje: "5" },
  // Un contrato de tres años (plazo mínimo de la Ley 7527). Los 15 días para
  // reclamar los elegimos nosotros: ninguna ley fija un plazo de devolución.
  dias: { fin: "1095", reclamo: "15", respuesta: "10", mediacion: "30", arbitraje: "60" },
};
const esCuenta = (a: string) => StrKey.isValidEd25519PublicKey(a.trim());

/**
 * La inmobiliaria crea la garantía y paga la tarifa. El inquilino la deposita
 * después. Si el propietario alquila directo, él mismo hace de inmobiliaria.
 */
type CuentasDemo = Record<RolDemo, string>;

export function Crear({ yo, alCrear, cuentasDemo }: { yo?: string; alCrear: () => void; cuentasDemo?: CuentasDemo }) {
  const [soyPropietario, setSoyPropietario] = useState(false);
  const [propietario, setPropietario] = useState("");
  const [inquilino, setInquilino] = useState("");
  const [mediador, setMediador] = useState("");
  const [arbitro, setArbitro] = useState("");
  const [alquiler, setAlquiler] = useState("1200");
  const [monto, setMonto] = useState("1200");
  const [unidad, setUnidad] = useState<Unidad>("minutos");
  const [fin, setFin] = useState(PRESETS.minutos.fin);
  const [reclamo, setReclamo] = useState(PRESETS.minutos.reclamo);
  const [respuesta, setRespuesta] = useState(PRESETS.minutos.respuesta);
  const [mediacion, setMediacion] = useState(PRESETS.minutos.mediacion);
  const [arbitraje, setArbitraje] = useState(PRESETS.minutos.arbitraje);
  const [tc, setTc] = useState<TipoDeCambio>();
  const [archivo, setArchivo] = useState<File>();
  const [hash, setHash] = useState<Uint8Array>();
  const [actaArchivo, setActaArchivo] = useState<File>();
  const [acta, setActa] = useState<Uint8Array>();
  const [config, setConfig] = useState<Config>();
  /** Si este despliegue deja elegir. Los anteriores invierten siempre que tengan vault. Sin leer, undefined. */
  const [seElige, setSeElige] = useState<boolean>();
  const [errorLectura, setErrorLectura] = useState<string>();
  const [intento, setIntento] = useState(0);
  const [invertir, setInvertir] = useState(true);
  const [permiso, setPermiso] = useState<bigint>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [hecho, setHecho] = useState<{ id: number; hash: string }>();

  useEffect(() => {
    tipoDeCambio().then(setTc);
  }, []);

  useEffect(() => {
    let vivo = true;
    Promise.all([lectura.config(), lectura.totales()])
      .then(([c, t]) => {
        if (!vivo) return;
        setConfig(c);
        setSeElige(t.invertido !== undefined);
        setErrorLectura(undefined);
      })
      .catch((e) => vivo && setErrorLectura(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [intento]);
  /** Sin la tarifa ni saber si se elige invertir, lo que se firmaría sería otra cosa. */
  const listo = !!config && seElige !== undefined;

  function cambiarUnidad(u: Unidad) {
    setUnidad(u);
    const p = PRESETS[u];
    setFin(p.fin);
    setReclamo(p.reclamo);
    setRespuesta(p.respuesta);
    setMediacion(p.mediacion);
    setArbitraje(p.arbitraje);
  }

  const montoLeido = aUnidad(monto);
  const alquilerLeido = aUnidad(alquiler);
  const segRespuesta = Math.round(aNumero(respuesta) * SEG[unidad]);
  const respuestaCorta = segRespuesta > 0 && segRespuesta < 3 * SEG.dias && unidad === "dias" ? segRespuesta : undefined;
  const masDeUnMes = !!montoLeido && !!alquilerLeido && montoLeido > alquilerLeido;

  useEffect(() => {
    if (yo) lectura.permiso(yo).then(setPermiso).catch(() => setPermiso(0n));
  }, [yo, ocupado]);

  useEffect(() => {
    setHash(undefined);
    if (archivo) huella(archivo).then(setHash);
  }, [archivo]);

  useEffect(() => {
    setActa(undefined);
    if (actaArchivo) huella(actaArchivo).then(setActa);
  }, [actaArchivo]);

  function completarEjemplo(c: CuentasDemo) {
    setSoyPropietario(true);
    setInquilino(c.inquilino);
    setMediador(c.conciliador);
    setArbitro(c.arbitro);
    setAlquiler("300");
    setMonto("300");
    cambiarUnidad("minutos");
    setArchivo(documentoDeEjemplo("contrato de alquiler"));
    setActaArchivo(documentoDeEjemplo("acta de entrada"));
  }

  const tarifa = config?.tarifa ?? 0n;
  const falta = tarifa > 0n && (permiso ?? 0n) < tarifa;
  const minPlazo = config ? Number(config.min_plazo) : undefined;

  function validar(): Terminos | string {
    if (!listo) return "Todavía estamos leyendo el contrato. Probá en unos segundos.";
    if (!yo) return "Conectá tu wallet: vas a firmar como inmobiliaria.";
    const prop = soyPropietario ? yo : propietario.trim();
    if (!esCuenta(prop)) return "La dirección del propietario no es válida.";
    if (!esCuenta(inquilino)) return "La dirección del inquilino no es válida.";
    if (!esCuenta(mediador)) return "La dirección del conciliador no es válida.";
    if (!esCuenta(arbitro)) return "La dirección del árbitro no es válida.";
    const [inq, med, arb] = [inquilino.trim(), mediador.trim(), arbitro.trim()];
    const ladoDueno = [yo, prop];
    if ([inq, med, arb].some((x) => ladoDueno.includes(x)) || new Set([inq, med, arb]).size < 3)
      return "Inquilino, conciliador y árbitro tienen que ser cuentas distintas entre sí y de la inmobiliaria y el propietario.";
    const m = aUnidad(monto);
    if (!m || m <= 0n) return "El monto no es válido.";
    const seg = (x: string) => Math.round(aNumero(x) * SEG[unidad]);
    const plazos = [reclamo, respuesta, mediacion, arbitraje].map(seg);
    if (plazos.some((p) => !Number.isFinite(p) || p <= 0)) return "Revisá los plazos.";
    if (minPlazo && plazos.some((p) => p < minPlazo)) return `Cada plazo tiene que ser de al menos ${duracion(minPlazo)}.`;
    if (plazos.reduce((a, b) => a + b, 0) > UN_ANO)
      return "Reclamo, respuesta, conciliación y arbitraje suman más de un año: las acciones del alquiler prescriben en un año (art. 120, Ley 7527).";
    const finSeg = seg(fin);
    if (!Number.isFinite(finSeg) || finSeg <= 0) return "Revisá la duración del alquiler.";
    if (!hash) return "Subí el contrato de alquiler para calcular su huella.";
    if (!acta) return "Subí el acta de entrada para calcular su huella.";
    return {
      propietario: prop,
      inquilino: inq,
      ...(seElige && { invertir: invertir && !!config?.boveda }),
      mediador: med,
      arbitro: arb,
      monto: m,
      fin: BigInt(Math.floor(Date.now() / 1000) + finSeg),
      plazos: {
        reclamo: BigInt(plazos[0]),
        respuesta: BigInt(plazos[1]),
        mediacion: BigInt(plazos[2]),
        arbitraje: BigInt(plazos[3]),
      },
      hash_contrato: hash,
      acta_entrada: acta,
    };
  }

  async function hacer(f: () => Promise<void>) {
    setError(undefined);
    setOcupado(true);
    try {
      await f();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setHecho(undefined);
    const t = validar();
    if (typeof t === "string") return setError(t);
    hacer(async () => {
      const r = await accion.crear(yo!, t);
      setHecho({ id: Number(r.valor), hash: r.hash });
      alCrear();
    });
  }

  const enSegundos = (x: string) => Math.round(aNumero(x) * SEG[unidad]);
  /** Lo mismo que se va a firmar: sin poder elegir, el contrato invierte siempre que tenga vault. */
  const rinde = !config || seElige === undefined ? undefined : !!config.boveda && (seElige ? invertir : true);

  const campo = (Icono: LucideIcon, texto: string, valor: string, cambiar: (v: string) => void, ayuda?: string) => (
    <label>
      <span className="flex items-center gap-2">
        <Icono size={19} className="text-petroleo" aria-hidden /> {texto}
      </span>
      <input value={valor} onChange={(e) => cambiar(e.target.value)} placeholder="G…" spellCheck={false} />
      {ayuda && <small className="letra-chica">{ayuda}</small>}
    </label>
  );

  const plazo = (texto: string, valor: string, cambiar: (v: string) => void) => (
    <label className="renglon-plazo">
      <span>{texto}</span>
      <input value={valor} onChange={(e) => cambiar(e.target.value)} inputMode="decimal" />
      <span className="font-normal text-suave">{unidad === "dias" ? "días" : "minutos"}</span>
    </label>
  );

  return (
    <section>
      <a className="mb-4 inline-flex items-center gap-1.5 text-suave hover:text-tinta" href="#/garantias">
        <ArrowLeft size={18} aria-hidden /> Garantías
      </a>
      <h1>Crear una garantía</h1>
      <p className="bajada">
        Firmás como inmobiliaria. El contrato guarda los términos y espera que el inquilino deposite. Hasta que
        deposite, podés cancelarla y la tarifa vuelve.
      </p>
      <form className="crear" onSubmit={enviar}>
        <div className="crear-tramos">
          <Tramo id="quienes" titulo="Quiénes participan">
            {cuentasDemo && (
              <button type="button" className="secundario justify-self-start" onClick={() => completarEjemplo(cuentasDemo)}>
                Completar con las cuentas y documentos de la prueba
              </button>
            )}
            <label className="en-linea">
              <input type="checkbox" className="flex-none" checked={soyPropietario} onChange={(e) => setSoyPropietario(e.target.checked)} />
              Soy el propietario y alquilo directo, sin inmobiliaria
            </label>
            {!soyPropietario && campo(House, "Propietario", propietario, setPropietario, "Recibe lo que se reconozca por daños o deudas.")}
            {campo(KeyRound, "Inquilino", inquilino, setInquilino)}
            {esCuenta(inquilino) && <HistorialDe cuenta={inquilino.trim()} titulo="Historial del inquilino" />}
            {campo(
              Handshake,
              "Conciliador",
              mediador,
              setMediador,
              "Por ejemplo, de una Casa de Justicia (gratuita) o de un centro de conciliación. No decide: registra el acta si las partes se ponen de acuerdo ante él (Ley 7727, art. 9).",
            )}
            {campo(
              Scale,
              "Árbitro",
              arbitro,
              setArbitro,
              "Decide solo si la conciliación termina sin acuerdo. Lo pactan las partes en el contrato; contra su laudo solo caben los recursos de nulidad y de revisión (Ley 7727, arts. 58 y 64).",
            )}
          </Tramo>

          <Tramo id="cuanto" titulo="Cuánto se deposita">
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
              <label>
                Alquiler mensual (USDC)
                <input className="monto-grande" value={alquiler} onChange={(e) => setAlquiler(e.target.value)} inputMode="decimal" />
                {tc && alquilerLeido && (
                  <small className="letra-chica">
                    {usdcExacto(alquilerLeido)} USDC, {enColones(alquilerLeido, tc)}, {notaCambio(tc)}
                  </small>
                )}
              </label>
              <label>
                Depósito de garantía (USDC)
                <input className="monto-grande" value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
                {tc && montoLeido && (
                  <small className="letra-chica">
                    {usdcExacto(montoLeido)} USDC, {enColones(montoLeido, tc)}, {notaCambio(tc)}
                  </small>
                )}
              </label>
            </div>
            <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              <small className="letra-chica">
                Sugerimos un mes de alquiler: es lo habitual y lo que propone el expediente 25.288. Un alquiler pactado en
                dólares no se reajusta durante el contrato y se puede pagar en colones (Ley 7527, arts. 57 y 67).
              </small>
              <small className="letra-chica">
                El depósito queda en dólares. Para quien gana en colones, eso tiene un riesgo: si el colón se aprecia
                mientras dura el alquiler, al volver el depósito alcanza para menos colones de los que puso, y si se deprecia,
                para más.
              </small>
            </div>
            {seElige && config?.boveda && (
              <fieldset className="mt-2 rounded-none border-0 p-0">
                <legend className="mb-3 p-0 font-semibold">Mientras dura el alquiler, el depósito</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="opcion">
                    <input type="radio" name="invertir" checked={invertir} onChange={() => setInvertir(true)} />
                    <span>
                      Rinde en el vault
                      <small>El interés es del inquilino. Si el vault pierde, la pérdida también es suya.</small>
                    </span>
                  </label>
                  <label className="opcion">
                    <input type="radio" name="invertir" checked={!invertir} onChange={() => setInvertir(false)} />
                    <span>
                      Queda quieto en el contrato
                      <small>No gana ni pierde: al final está el mismo monto que entró.</small>
                    </span>
                  </label>
                </div>
                <small className="letra-chica">El inquilino lo ve antes de depositar y firma lo mismo. Después nadie lo puede cambiar.</small>
              </fieldset>
            )}
            {masDeUnMes && <p className="nota">El depósito supera un mes de alquiler.</p>}
          </Tramo>

          <Tramo id="plazos" titulo="Plazos">
            <label className="en-linea">
              Unidad
              <select className="sm:max-w-72" value={unidad} onChange={(e) => cambiarUnidad(e.target.value as Unidad)}>
                <option value="minutos">minutos, para probar</option>
                <option value="dias">días, los de Costa Rica</option>
              </select>
            </label>
            <div>
              {plazo("El alquiler termina en", fin, setFin)}
              {plazo("Para reclamar después del fin", reclamo, setReclamo)}
              {plazo("Para que el inquilino responda", respuesta, setRespuesta)}
              {plazo("Para la conciliación", mediacion, setMediacion)}
              {plazo("Para que el árbitro decida", arbitraje, setArbitraje)}
            </div>
            {respuestaCorta && (
              <p className="nota">
                Le das {plazoEnPalabras(respuestaCorta)} al inquilino para responder un reclamo. En un alquiler real, dale al menos 3 días.
              </p>
            )}
            <small className="letra-chica">
              En días: vuelve todo si en 15 días nadie reclama. Los plazos de la disputa no pueden sumar más de un año, que es
              lo que tardan en prescribir las acciones del alquiler (art. 120, Ley 7527).
              {minPlazo !== undefined && ` Este despliegue exige al menos ${duracion(minPlazo)} por plazo.`}
            </small>
          </Tramo>

          <Tramo id="documentos" titulo="Documentos">
            <label className={hash ? "documento cargado" : "documento"}>
              <span className="flex items-center gap-2">
                {hash ? <Check size={19} className="text-petroleo" aria-hidden /> : <ScrollText size={19} className="text-petroleo" aria-hidden />}
                Contrato de alquiler firmado
              </span>
              <input type="file" onChange={(e) => setArchivo(e.target.files?.[0])} />
              <small className="letra-chica">
                Se calcula su huella SHA-256 en tu navegador. El archivo no se sube a ningún lado.
                {hash && <code className="huella">{hex(hash)}</code>}
              </small>
            </label>
            <label className={acta ? "documento cargado" : "documento"}>
              <span className="flex items-center gap-2">
                {acta ? <Check size={19} className="text-petroleo" aria-hidden /> : <FileText size={19} className="text-petroleo" aria-hidden />}
                Acta de entrada
              </span>
              <input type="file" onChange={(e) => setActaArchivo(e.target.files?.[0])} />
              <small className="letra-chica">
                El estado de la vivienda al entregarla, con fotos por ambiente, firmada por las dos partes. Los daños y la
                limpieza se miden contra esta acta, así el desgaste normal nunca se cobra. También queda solo su huella.
                {acta && <code className="huella">{hex(acta)}</code>}
              </small>
            </label>
          </Tramo>
        </div>

        {/* Va antes de la tarifa: en celular es el repaso justo antes de firmar. */}
        <div className="crear-resumen">
          <ResumenGarantia
            monto={montoLeido}
            tc={tc}
            rinde={rinde}
            plazos={{
              fin: enSegundos(fin),
              reclamo: enSegundos(reclamo),
              respuesta: enSegundos(respuesta),
              mediacion: enSegundos(mediacion),
              arbitraje: enSegundos(arbitraje),
            }}
          />
        </div>

        <div className="crear-firma" role="group" aria-labelledby="tramo-firma">
          <h2 id="tramo-firma" className="m-0! text-[1.45rem]!">{config && tarifa === 0n ? "Firma" : "Tarifa y firma"}</h2>
          {tarifa > 0n && (
            <p>
              La tarifa es de <strong>{usdc(tarifa)} USDC</strong> por garantía. Queda retenida en el contrato hasta
              que el inquilino deposita; si cancelás antes, vuelve entera.
            </p>
          )}
          <MensajeError
            texto={errorLectura}
            alReintentar={() => {
              setErrorLectura(undefined);
              setIntento((x) => x + 1);
            }}
          />
          <div className="acciones">
            {tarifa > 0n && (
              <button
                type="button"
                disabled={ocupado || !yo || !falta}
                onClick={() => hacer(async () => void (await accion.aprobar(yo!, tarifa)))}
              >
                1. Aprobar la tarifa
              </button>
            )}
            <button disabled={ocupado || falta || !listo}>
              {ocupado ? "Firmando…" : !listo && !errorLectura ? "Leyendo el contrato…" : tarifa > 0n ? "2. Crear garantía" : "Crear garantía"}
            </button>
          </div>
          <MensajeError texto={error} />
          {hecho && (
            <p className="ok" role="status">
              Garantía N.º {hecho.id} creada.{" "}
              <a href={`${EXPLORADOR}/tx/${hecho.hash}`} target="_blank" rel="noreferrer">
                Ver la transacción
              </a>
              . Pasale al inquilino el número y tu dirección, que va a comparar antes de depositar desde{" "}
              <a href="#/garantias">Garantías</a>.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

/** Una parte del formulario, con su título. */
function Tramo({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <div className="tramo" role="group" aria-labelledby={`tramo-${id}`}>
      <h2 id={`tramo-${id}`} className="m-0! text-[1.45rem]!">{titulo}</h2>
      {children}
    </div>
  );
}
