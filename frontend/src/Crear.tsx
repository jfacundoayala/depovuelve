import { useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import {
  accion,
  aUnidad,
  duracion,
  EXPLORADOR,
  hex,
  huella,
  lectura,
  mensajeDeError,
  usdc,
  type Config,
  type Terminos,
} from "./stellar";

type Unidad = "minutos" | "dias";
const SEG: Record<Unidad, number> = { minutos: 60, dias: 86_400 };
const esCuenta = (a: string) => StrKey.isValidEd25519PublicKey(a.trim());

/**
 * La inmobiliaria crea la garantía y paga la tarifa. El inquilino la deposita
 * después. Si el propietario alquila directo, él mismo hace de inmobiliaria.
 */
export function Crear({ yo, alCrear }: { yo?: string; alCrear: () => void }) {
  const [soyPropietario, setSoyPropietario] = useState(false);
  const [propietario, setPropietario] = useState("");
  const [inquilino, setInquilino] = useState("");
  const [mediador, setMediador] = useState("");
  const [arbitro, setArbitro] = useState("");
  const [monto, setMonto] = useState("2500");
  const [unidad, setUnidad] = useState<Unidad>("minutos");
  const [fin, setFin] = useState("10");
  const [reclamo, setReclamo] = useState("5");
  const [respuesta, setRespuesta] = useState("5");
  const [mediacion, setMediacion] = useState("5");
  const [arbitraje, setArbitraje] = useState("5");
  const [archivo, setArchivo] = useState<File>();
  const [hash, setHash] = useState<Uint8Array>();
  const [config, setConfig] = useState<Config>();
  const [permiso, setPermiso] = useState<bigint>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [hecho, setHecho] = useState<{ id: number; hash: string }>();

  useEffect(() => {
    lectura.config().then(setConfig).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (yo) lectura.permiso(yo).then(setPermiso).catch(() => setPermiso(0n));
  }, [yo, ocupado]);

  useEffect(() => {
    setHash(undefined);
    if (archivo) huella(archivo).then(setHash);
  }, [archivo]);

  const tarifa = config?.tarifa ?? 0n;
  const falta = tarifa > 0n && (permiso ?? 0n) < tarifa;
  const minPlazo = config ? Number(config.min_plazo) : undefined;

  function validar(): Terminos | string {
    if (!yo) return "Conectá tu wallet: vas a firmar como inmobiliaria.";
    const prop = soyPropietario ? yo : propietario.trim();
    if (!esCuenta(prop)) return "La dirección del propietario no es válida.";
    if (!esCuenta(inquilino)) return "La dirección del inquilino no es válida.";
    if (!esCuenta(mediador)) return "La dirección del mediador no es válida.";
    if (!esCuenta(arbitro)) return "La dirección del árbitro no es válida.";
    const [inq, med, arb] = [inquilino.trim(), mediador.trim(), arbitro.trim()];
    const ladoDueno = [yo, prop];
    if ([inq, med, arb].some((x) => ladoDueno.includes(x)) || new Set([inq, med, arb]).size < 3)
      return "Inquilino, mediador y árbitro tienen que ser cuentas distintas entre sí y de la inmobiliaria y el propietario.";
    const m = aUnidad(monto);
    if (!m || m <= 0n) return "El monto no es válido.";
    const seg = (x: string) => Math.round(Number(x.replace(",", ".")) * SEG[unidad]);
    const plazos = [reclamo, respuesta, mediacion, arbitraje].map(seg);
    if (plazos.some((p) => !Number.isFinite(p) || p <= 0)) return "Revisá los plazos.";
    if (minPlazo && plazos.some((p) => p < minPlazo)) return `Cada plazo tiene que ser de al menos ${duracion(minPlazo)}.`;
    const finSeg = seg(fin);
    if (!Number.isFinite(finSeg) || finSeg <= 0) return "Revisá la duración del alquiler.";
    if (!hash) return "Subí el contrato de alquiler para calcular su huella.";
    return {
      propietario: prop,
      inquilino: inq,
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

  const campo = (texto: string, valor: string, cambiar: (v: string) => void, ayuda?: string) => (
    <label>
      {texto}
      <input value={valor} onChange={(e) => cambiar(e.target.value)} placeholder="G…" spellCheck={false} />
      {ayuda && <small>{ayuda}</small>}
    </label>
  );

  return (
    <section>
      <h1>Crear una garantía</h1>
      <p className="bajada">
        Firmás como inmobiliaria. El contrato guarda los términos y espera que el inquilino deposite. Hasta que
        deposite, podés cancelarla y la tarifa vuelve.
      </p>
      <form className="formulario" onSubmit={enviar}>
        <label className="en-linea">
          <input type="checkbox" checked={soyPropietario} onChange={(e) => setSoyPropietario(e.target.checked)} />
          Soy el propietario y alquilo directo, sin inmobiliaria
        </label>
        {!soyPropietario && campo("Propietario", propietario, setPropietario, "Recibe lo que se reconozca por daños o deudas.")}
        {campo("Inquilino", inquilino, setInquilino)}
        {campo("Mediador", mediador, setMediador, "Mediador elegido al firmar. Solo registra el acta si las partes se ponen de acuerdo ante él.")}
        {campo("Árbitro", arbitro, setArbitro, "Decide solo si la mediación termina sin acuerdo. Lo pactan las partes en el contrato.")}
        <label>
          Monto de la garantía (USDC)
          <input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
        </label>

        <fieldset>
          <legend>Plazos</legend>
          <label className="en-linea">
            Unidad
            <select value={unidad} onChange={(e) => setUnidad(e.target.value as Unidad)}>
              <option value="minutos">minutos (para probar)</option>
              <option value="dias">días</option>
            </select>
          </label>
          <div className="grilla">
            <label>
              El alquiler termina en
              <input value={fin} onChange={(e) => setFin(e.target.value)} inputMode="decimal" />
            </label>
            <label>
              Para reclamar después del fin
              <input value={reclamo} onChange={(e) => setReclamo(e.target.value)} inputMode="decimal" />
            </label>
            <label>
              Para que el inquilino responda
              <input value={respuesta} onChange={(e) => setRespuesta(e.target.value)} inputMode="decimal" />
            </label>
            <label>
              Para la mediación
              <input value={mediacion} onChange={(e) => setMediacion(e.target.value)} inputMode="decimal" />
            </label>
            <label>
              Para que el árbitro decida
              <input value={arbitraje} onChange={(e) => setArbitraje(e.target.value)} inputMode="decimal" />
            </label>
          </div>
          {minPlazo !== undefined && <small>Este contrato exige al menos {duracion(minPlazo)} por plazo.</small>}
        </fieldset>

        <label>
          Contrato de alquiler firmado
          <input type="file" onChange={(e) => setArchivo(e.target.files?.[0])} />
          <small>
            Se calcula su huella SHA-256 en tu navegador. El archivo no se sube a ningún lado.
            {hash && <code className="huella">{hex(hash)}</code>}
          </small>
        </label>

        {tarifa > 0n && (
          <p className="nota">
            La tarifa es de <strong>{usdc(tarifa)} USDC</strong> por garantía. Queda retenida en el contrato hasta
            que el inquilino deposita; si cancelás antes, vuelve entera.
          </p>
        )}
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
          <button disabled={ocupado || falta}>
            {ocupado ? "Firmando…" : tarifa > 0n ? "2. Crear garantía" : "Crear garantía"}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {hecho && (
          <p className="ok">
            Garantía N.º {hecho.id} creada.{" "}
            <a href={`${EXPLORADOR}/tx/${hecho.hash}`} target="_blank" rel="noreferrer">
              Ver la transacción
            </a>
            . Pasale el número al inquilino para que deposite desde <a href="#/garantias">Garantías</a>.
          </p>
        )}
      </form>
    </section>
  );
}
