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
  type Terminos,
} from "./stellar";

type Unidad = "minutos" | "dias";
const SEG: Record<Unidad, number> = { minutos: 60, dias: 86_400 };

/** El propietario crea la garantía. El inquilino la deposita después. */
export function Crear({ yo, alCrear }: { yo?: string; alCrear: () => void }) {
  const [inquilino, setInquilino] = useState("");
  const [mediador, setMediador] = useState("");
  const [monto, setMonto] = useState("1200");
  const [unidad, setUnidad] = useState<Unidad>("minutos");
  const [fin, setFin] = useState("10");
  const [reclamo, setReclamo] = useState("5");
  const [respuesta, setRespuesta] = useState("5");
  const [plazoMediador, setPlazoMediador] = useState("5");
  const [archivo, setArchivo] = useState<File>();
  const [hash, setHash] = useState<Uint8Array>();
  const [minPlazo, setMinPlazo] = useState<number>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [hecho, setHecho] = useState<{ id: number; hash: string }>();

  useEffect(() => {
    lectura.minPlazo().then(setMinPlazo).catch(() => undefined);
  }, []);

  useEffect(() => {
    setHash(undefined);
    if (archivo) huella(archivo).then(setHash);
  }, [archivo]);

  function validar(): Terminos | string {
    if (!yo) return "Conectá tu wallet: vas a firmar como propietario.";
    if (!StrKey.isValidEd25519PublicKey(inquilino.trim())) return "La dirección del inquilino no es válida.";
    if (!StrKey.isValidEd25519PublicKey(mediador.trim())) return "La dirección del mediador no es válida.";
    const partes = new Set([yo, inquilino.trim(), mediador.trim()]);
    if (partes.size < 3) return "Propietario, inquilino y mediador tienen que ser tres cuentas distintas.";
    const m = aUnidad(monto);
    if (!m || m <= 0n) return "El monto no es válido.";
    const seg = (x: string) => Math.round(Number(x.replace(",", ".")) * SEG[unidad]);
    const plazos = [seg(reclamo), seg(respuesta), seg(plazoMediador)];
    if (plazos.some((p) => !Number.isFinite(p) || p <= 0)) return "Revisá los plazos.";
    if (minPlazo && plazos.some((p) => p < minPlazo))
      return `Cada plazo tiene que ser de al menos ${duracion(minPlazo)}.`;
    const finSeg = seg(fin);
    if (!Number.isFinite(finSeg) || finSeg <= 0) return "Revisá la duración del alquiler.";
    if (!hash) return "Subí el contrato de alquiler para calcular su huella.";
    return {
      inquilino: inquilino.trim(),
      mediador: mediador.trim(),
      monto: m,
      fin: BigInt(Math.floor(Date.now() / 1000) + finSeg),
      plazos: { reclamo: BigInt(plazos[0]), respuesta: BigInt(plazos[1]), mediador: BigInt(plazos[2]) },
      hash_contrato: hash,
    };
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setHecho(undefined);
    const t = validar();
    if (typeof t === "string") return setError(t);
    setOcupado(true);
    try {
      const r = await accion.crear(yo!, t);
      setHecho({ id: Number(r.valor), hash: r.hash });
      alCrear();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section>
      <h1>Crear una garantía</h1>
      <p className="bajada">
        Firmás como propietario. El contrato guarda los términos y espera que el inquilino deposite. Hasta que
        deposite, podés cancelarla.
      </p>
      <form className="formulario" onSubmit={enviar}>
        <label>
          Inquilino
          <input value={inquilino} onChange={(e) => setInquilino(e.target.value)} placeholder="G…" spellCheck={false} />
        </label>
        <label>
          Mediador
          <input value={mediador} onChange={(e) => setMediador(e.target.value)} placeholder="G…" spellCheck={false} />
          <small>Decide solo si hay disputa. Por ejemplo, la inmobiliaria o un centro de mediación.</small>
        </label>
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
              Para que el mediador decida
              <input value={plazoMediador} onChange={(e) => setPlazoMediador(e.target.value)} inputMode="decimal" />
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

        <button disabled={ocupado}>{ocupado ? "Firmando…" : "Crear garantía"}</button>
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
