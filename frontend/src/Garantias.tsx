import { useEffect, useState } from "react";
import {
  accion,
  aUnidad,
  corta,
  duracion,
  EXPLORADOR,
  fecha,
  hex,
  huella,
  lectura,
  mensajeDeError,
  usdc,
  type Estado,
  type Garantia,
} from "./stellar";

const ESTADOS: Record<Estado, string> = {
  Creada: "Esperando el depósito",
  Activa: "Plata guardada",
  Reclamada: "Reclamo abierto",
  EnDisputa: "En disputa",
  Cerrada: "Cerrada",
  Cancelada: "Cancelada",
};

type Props = { yo?: string; version: number; alCambiar: () => void };

export function Garantias({ yo, version, alCambiar }: Props) {
  const [lista, setLista] = useState<Garantia[]>();
  const [soloMias, setSoloMias] = useState(true);
  const [error, setError] = useState<string>();
  const [, setTic] = useState(0);

  useEffect(() => {
    let vivo = true;
    lectura
      .ultimas(40)
      .then((l) => vivo && setLista(l))
      .catch((e) => vivo && setError(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [version]);

  // Los botones dependen de la hora: se recalculan cada 5 segundos.
  useEffect(() => {
    const t = setInterval(() => setTic((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const esParte = (g: Garantia) =>
    !!yo && [g.propietario, g.terminos.inquilino, g.terminos.mediador].includes(yo);
  const visibles = lista?.filter((g) => !soloMias || !yo || esParte(g));

  return (
    <section>
      <h1>Garantías</h1>
      {yo && (
        <label className="en-linea">
          <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} />
          Solo donde soy parte
        </label>
      )}
      {error && <p className="error">{error}</p>}
      {!lista && !error && <p>Leyendo el contrato…</p>}
      {visibles?.length === 0 && (
        <p className="vacio">
          No hay garantías {soloMias && yo ? "donde seas parte" : "todavía"}. <a href="#/crear">Crear una</a>.
        </p>
      )}
      <div className="tarjetas">
        {visibles?.map((g) => (
          <Tarjeta key={g.id} g={g} yo={yo} alCambiar={alCambiar} />
        ))}
      </div>
    </section>
  );
}

function Tarjeta({ g, yo, alCambiar }: { g: Garantia; yo?: string; alCambiar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [ultima, setUltima] = useState<string>();
  const [permiso, setPermiso] = useState<bigint>();

  const ahora = Math.floor(Date.now() / 1000);
  const t = g.terminos;
  const fin = Number(t.fin);
  const venceReclamo = fin + Number(t.plazos.reclamo);
  const venceRespuesta = Number(g.reclamo_en) + Number(t.plazos.respuesta);
  const venceMediador = Number(g.disputa_en) + Number(t.plazos.mediador);
  const soy = {
    propietario: yo === g.propietario,
    inquilino: yo === t.inquilino,
    mediador: yo === t.mediador,
  };

  useEffect(() => {
    if (g.estado === "Creada" && soy.inquilino) lectura.permiso(yo!).then(setPermiso).catch(() => setPermiso(0n));
  }, [g.estado, soy.inquilino, yo, ultima]);

  async function hacer(f: () => Promise<{ hash: string }>) {
    setOcupado(true);
    setError(undefined);
    try {
      const r = await f();
      setUltima(r.hash);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  const rol = soy.propietario ? "propietario" : soy.inquilino ? "inquilino" : soy.mediador ? "mediador" : undefined;

  return (
    <article className={`tarjeta estado-${g.estado}`}>
      <header>
        <strong>N.º {g.id}</strong>
        <span className="chip">{ESTADOS[g.estado]}</span>
        {rol && <span className="chip rol">Sos {rol}</span>}
      </header>
      <p className="monto">{usdc(t.monto)} USDC</p>
      <dl>
        <dt>Propietario</dt>
        <dd>{corta(g.propietario)}</dd>
        <dt>Inquilino</dt>
        <dd>{corta(t.inquilino)}</dd>
        <dt>Mediador</dt>
        <dd>{corta(t.mediador)}</dd>
        <dt>Fin del alquiler</dt>
        <dd>{fecha(fin)}</dd>
        {g.estado !== "Creada" && g.estado !== "Cancelada" && (
          <>
            <dt>Guardado ahora</dt>
            <dd>{usdc(g.saldo)} USDC</dd>
          </>
        )}
        {g.reclamado > 0n && (
          <>
            <dt>Reclamado</dt>
            <dd title={g.hash_prueba ? hex(g.hash_prueba) : ""}>{usdc(g.reclamado)} USDC con prueba</dd>
          </>
        )}
        {g.estado === "Cerrada" && (
          <>
            <dt>Al inquilino</dt>
            <dd>{usdc(g.al_inquilino)} USDC</dd>
            <dt>Al propietario</dt>
            <dd>{usdc(g.al_propietario)} USDC</dd>
          </>
        )}
      </dl>

      <Plazo g={g} ahora={ahora} venceReclamo={venceReclamo} venceRespuesta={venceRespuesta} venceMediador={venceMediador} />

      <div className="acciones">
        {g.estado === "Creada" && soy.inquilino && (
          <>
            <button
              disabled={ocupado || (permiso ?? 0n) >= t.monto}
              onClick={() => hacer(() => accion.aprobar(yo!, t.monto))}
            >
              1. Aprobar {usdc(t.monto)} USDC
            </button>
            <button
              disabled={ocupado || (permiso ?? 0n) < t.monto}
              onClick={() => hacer(() => accion.depositar(yo!, g))}
            >
              2. Depositar
            </button>
          </>
        )}
        {g.estado === "Creada" && soy.propietario && (
          <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.cancelar(yo!, g.id))}>
            Cancelar
          </button>
        )}
        {g.estado === "Activa" && soy.propietario && (
          <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.liberar(yo!, g.id))}>
            Devolver todo al inquilino
          </button>
        )}
        {g.estado === "Activa" && soy.propietario && ahora >= fin && ahora < venceReclamo && (
          <Reclamar saldo={g.saldo} ocupado={ocupado} alReclamar={(m, p) => hacer(() => accion.reclamar(yo!, g.id, m, p))} />
        )}
        {g.estado === "Activa" && yo && ahora >= venceReclamo && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.devolverSinReclamo(yo, g.id))}>
            Nadie reclamó: devolver el 100 % al inquilino
          </button>
        )}
        {g.estado === "Reclamada" && soy.inquilino && ahora < venceRespuesta && (
          <>
            <button disabled={ocupado} onClick={() => hacer(() => accion.aceptarReclamo(yo!, g.id))}>
              Aceptar el reclamo
            </button>
            <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.disputar(yo!, g.id))}>
              Disputar
            </button>
          </>
        )}
        {g.estado === "Reclamada" && yo && ahora >= venceRespuesta && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.ejecutarReclamoFirme(yo, g.id))}>
            Sin respuesta: pagar el reclamo
          </button>
        )}
        {g.estado === "EnDisputa" && soy.mediador && ahora < venceMediador && (
          <Laudar reclamado={g.reclamado} ocupado={ocupado} alLaudar={(m) => hacer(() => accion.laudar(yo!, g.id, m))} />
        )}
        {g.estado === "EnDisputa" && yo && ahora >= venceMediador && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.liquidarSinLaudo(yo, g.id))}>
            El mediador no decidió: devolver todo al inquilino
          </button>
        )}
      </div>
      {!yo && g.estado !== "Cerrada" && g.estado !== "Cancelada" && (
        <small>Conectá tu wallet para ver lo que podés hacer.</small>
      )}
      {error && <p className="error">{error}</p>}
      {ultima && (
        <p className="ok">
          Listo.{" "}
          <a href={`${EXPLORADOR}/tx/${ultima}`} target="_blank" rel="noreferrer">
            Ver la transacción
          </a>
        </p>
      )}
    </article>
  );
}

function Plazo(p: { g: Garantia; ahora: number; venceReclamo: number; venceRespuesta: number; venceMediador: number }) {
  const { g, ahora } = p;
  const fin = Number(g.terminos.fin);
  const linea = (texto: string, hasta: number) =>
    hasta > ahora ? `${texto}: quedan ${duracion(hasta - ahora)}` : `${texto}: venció`;
  let texto: string | undefined;
  if (g.estado === "Activa")
    texto = ahora < fin ? linea("Fin del alquiler", fin) : linea("Plazo para reclamar", p.venceReclamo);
  if (g.estado === "Reclamada") texto = linea("Plazo para responder", p.venceRespuesta);
  if (g.estado === "EnDisputa") texto = linea("Plazo del mediador", p.venceMediador);
  return texto ? <p className="plazo">{texto}</p> : null;
}

function Reclamar(p: { saldo: bigint; ocupado: boolean; alReclamar: (monto: bigint, prueba: Uint8Array) => void }) {
  const [monto, setMonto] = useState("");
  const [archivo, setArchivo] = useState<File>();
  const [error, setError] = useState<string>();
  async function enviar() {
    const m = aUnidad(monto);
    if (!m || m <= 0n || m > p.saldo) return setError(`Un monto entre 0 y ${usdc(p.saldo)} USDC.`);
    if (!archivo) return setError("Subí la prueba (fotos, facturas o acta). Solo se guarda su huella.");
    setError(undefined);
    p.alReclamar(m, await huella(archivo));
  }
  return (
    <div className="subform">
      <input placeholder="Monto a reclamar" value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
      <input type="file" onChange={(e) => setArchivo(e.target.files?.[0])} />
      <button disabled={p.ocupado} onClick={enviar}>
        Reclamar
      </button>
      <small>Lo que no reclames vuelve al inquilino en el acto.</small>
      {error && <span className="error">{error}</span>}
    </div>
  );
}

function Laudar(p: { reclamado: bigint; ocupado: boolean; alLaudar: (alPropietario: bigint) => void }) {
  const [monto, setMonto] = useState("");
  const [error, setError] = useState<string>();
  function enviar() {
    const m = monto.trim() === "0" ? 0n : aUnidad(monto);
    if (m === null || m < 0n || m > p.reclamado) return setError(`Entre 0 y ${usdc(p.reclamado)} USDC.`);
    setError(undefined);
    p.alLaudar(m);
  }
  return (
    <div className="subform">
      <input placeholder="Para el propietario" value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
      <button disabled={p.ocupado} onClick={enviar}>
        Decidir
      </button>
      <small>El resto vuelve al inquilino.</small>
      {error && <span className="error">{error}</span>}
    </div>
  );
}
