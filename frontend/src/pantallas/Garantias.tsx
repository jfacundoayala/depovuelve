import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  accion,
  aUnidad,
  CONTRACT_ID,
  corta,
  duracion,
  EXPLORADOR,
  fecha,
  hex,
  huella,
  enPrueba,
  lectura,
  mensajeDeError,
  plazoEnPalabras,
  usdc,
  usdcExacto,
  CONCEPTOS,
  RUBRO_CORTO,
  type Acuerdo,
  type Concepto,
  type Estado,
  type FinPropuesto,
  type Garantia,
  type Rubro,
  type Totales,
} from "../stellar";
import { centavos } from "../dominio/vault";
import { Casita } from "../ui/Casita";
import { HistorialDe } from "../ui/Historial";
import { MensajeError } from "../ui/MensajeError";
import { documentoDeEjemplo } from "../dominio/demo";
import { enColones, notaCambio, tipoDeCambio, type TipoDeCambio } from "../dominio/cambio";

const ESTADOS: Record<Estado, string> = {
  Creada: "Esperando el depósito",
  Activa: "Plata guardada",
  Reclamada: "Reclamo abierto",
  EnMediacion: "En conciliación",
  EnArbitraje: "En arbitraje",
  Cerrada: "Cerrada",
  Cancelada: "Cancelada",
};

const EN_DISPUTA: Estado[] = ["Reclamada", "EnMediacion", "EnArbitraje"];
const TERMINADAS: Estado[] = ["Cerrada", "Cancelada"];

/** Garantías que se leen por vez, de la más nueva a la más vieja. */
const TANDA = 40;
/** Cada cuánto se releen las garantías abiertas que están en pantalla. */
const RELEER_MS = 30_000;
/** Con menos que esto para responder un reclamo, se avisa antes de depositar. */
const RESPUESTA_CORTA = 3 * 86_400;

type Props = { yo?: string; version: number; alCambiar: () => void };

const partes = (g: Garantia) => [
  g.administra,
  g.terminos.propietario,
  g.terminos.inquilino,
  g.terminos.mediador,
  g.terminos.arbitro,
];

export function Garantias({ yo, version, alCambiar }: Props) {
  const [lista, setLista] = useState<Garantia[]>();
  const [totales, setTotales] = useState<Totales>();
  const [soloMias, setSoloMias] = useState(true);
  const [error, setError] = useState<string>();
  const [, setTic] = useState(0);
  const [cuantas, setCuantas] = useState(TANDA);
  const [intento, setIntento] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const reintentar = useCallback(() => setIntento((x) => x + 1), []);

  useEffect(() => {
    let vivo = true;
    lectura.totales().then((x) => vivo && setTotales(x)).catch(() => undefined);
    setBuscando(true);
    lectura
      .ultimas(cuantas)
      .then((l) => {
        if (!vivo) return;
        setLista(l);
        setError(undefined);
      })
      .catch((e) => vivo && setError(mensajeDeError(e)))
      .finally(() => vivo && setBuscando(false));
    return () => {
      vivo = false;
    };
  }, [version, cuantas, intento]);

  // Lo que hace la otra parte aparece solo: se releen las abiertas y, si hay nuevas, todas.
  useEffect(() => {
    if (!lista) return;
    let vivo = true;
    const reloj = setInterval(async () => {
      if (document.hidden) return;
      try {
        if ((await lectura.cantidad()) !== (lista[0]?.id ?? 0)) return void (vivo && reintentar());
        const abiertas = lista.filter((g) => !TERMINADAS.includes(g.estado) && (!yo || !soloMias || partes(g).includes(yo)));
        const nuevas = new Map((await Promise.all(abiertas.map((g) => lectura.garantia(g.id)))).map((g) => [g.id, g]));
        if (vivo && nuevas.size > 0) setLista(lista.map((g) => nuevas.get(g.id) ?? g));
      } catch {
        // Un corte pasajero no borra lo que ya se ve: se prueba en la próxima vuelta.
      }
    }, RELEER_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [lista, yo, soloMias, reintentar]);

  // Los botones dependen de la hora: se recalculan cada 5 segundos.
  useEffect(() => {
    const t = setInterval(() => setTic((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const visibles = lista?.filter((g) => !soloMias || !yo || partes(g).includes(yo));
  // Los números son correlativos: la última leída dice cuántas quedan sin leer.
  const sinLeer = lista?.length ? lista[lista.length - 1].id - 1 : 0;

  return (
    <section>
      <div className="portada-garantias">
        <div className="mx-auto grid max-w-[74rem] items-end gap-x-12 gap-y-8 px-6 pt-12 pb-10 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h1 className="cifra-grande text-[clamp(2.6rem,5.4vw,4.2rem)]! tracking-[-0.045em]!">Cada casa, un depósito</h1>
            <p className="mt-4 max-w-[52ch] text-lg text-[#d5e2e4]">
              Con la luz prendida, la plata está guardada en el contrato. De día, el alquiler terminó y ya se repartió. Son casos de prueba en Testnet.
            </p>
          </div>
          <a className="boton boton-luz justify-self-start" href="#/crear">
            <Plus size={19} aria-hidden /> Crear garantía
          </a>
          <dl className="grid! grid-cols-2 gap-x-10! gap-y-4! md:col-span-2 md:grid-cols-[repeat(3,auto)] md:justify-start">
            {([
              ["Guardado ahora", totales && usdc(totales.en_guarda)],
              ["Devuelto a inquilinos", totales && usdc(centavos(totales.al_inquilino))],
              ["Rindió para inquilinos", totales && usdc(centavos(totales.rendimiento))],
            ] as const).map(([que, cuanto]) => (
              <div key={que}>
                <dt className="text-base text-[#d5e2e4]!">{que}</dt>
                <dd className="text-left! text-3xl font-light">{cuanto ?? "…"}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {yo && (
        <label className="en-linea mt-3">
          <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} />
          Solo donde soy parte
        </label>
      )}
      <MensajeError texto={error} alReintentar={reintentar} />
      {!lista && !error && <p>Leyendo el contrato…</p>}
      {visibles?.length === 0 && (
        <p className="vacio">
          No hay garantías {soloMias && yo ? (sinLeer > 0 ? `donde seas parte entre las últimas ${lista!.length}` : "donde seas parte") : "todavía"}. <a href="#/crear">Crear una</a>.
        </p>
      )}
      <div className="tarjetas">
        {visibles?.map((g) => (
          <Tarjeta key={g.id} g={g} yo={yo} alCambiar={alCambiar} />
        ))}
      </div>
      {sinLeer > 0 && (
        <p className="mt-6">
          <button className="secundario" disabled={buscando} onClick={() => setCuantas((x) => x + TANDA)}>
            {buscando ? "Buscando…" : `Buscar en las ${sinLeer} anteriores`}
          </button>
        </p>
      )}
    </section>
  );
}

function Tarjeta({ g, yo, alCambiar }: { g: Garantia; yo?: string; alCambiar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [ultima, setUltima] = useState<string>();
  const [permiso, setPermiso] = useState<bigint>();
  const [acuerdo, setAcuerdo] = useState<Acuerdo | null>();
  // undefined: todavía no se leyó, o el contrato no permite cambiar la fecha.
  const [otroFin, setOtroFin] = useState<FinPropuesto | null>();
  const [valor, setValor] = useState<bigint>();
  const [tc, setTc] = useState<TipoDeCambio>();

  const ahora = Math.floor(Date.now() / 1000);
  const t = g.terminos;
  const fin = Number(t.fin);
  const vence = {
    reclamo: fin + Number(t.plazos.reclamo),
    respuesta: Number(g.reclamo_en) + Number(t.plazos.respuesta),
    mediacion: Number(g.mediacion_en) + Number(t.plazos.mediacion),
    arbitraje: Number(g.arbitraje_en) + Number(t.plazos.arbitraje),
  };
  const soy = {
    administra: yo === g.administra,
    propietario: yo === t.propietario,
    inquilino: yo === t.inquilino,
    mediador: yo === t.mediador,
    arbitro: yo === t.arbitro,
  };
  const ladoDueno = soy.administra || soy.propietario;
  const enDisputa = EN_DISPUTA.includes(g.estado);

  // El permiso es uno solo por cuenta: otra garantía puede gastarlo, así que se relee siempre.
  // Si una relectura falla queda lo anterior, para no borrar lo que la persona está cargando.
  useEffect(() => {
    if (g.estado === "Creada" && soy.inquilino) lectura.permiso(yo!).then(setPermiso).catch(() => setPermiso((antes) => antes ?? 0n));
  }, [g, soy.inquilino, yo, ultima]);

  useEffect(() => {
    tipoDeCambio().then(setTc);
  }, []);

  useEffect(() => {
    if (enDisputa) lectura.acuerdo(g.id).then(setAcuerdo).catch(() => setAcuerdo((antes) => antes ?? null));
  }, [enDisputa, g, ultima]);

  useEffect(() => {
    if (g.estado === "Activa") lectura.finPropuesto(g.id).then((x) => setOtroFin(x ?? null)).catch(() => {});
  }, [g, ultima]);

  useEffect(() => {
    if (g.cuotas > 0n) lectura.valorActual(g.id).then(setValor).catch(() => setValor(undefined));
  }, [g.cuotas, g.id, ultima]);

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

  const roles = [
    soy.administra && (soy.propietario ? "propietario (alquila directo)" : "inmobiliaria"),
    soy.propietario && !soy.administra && "propietario",
    soy.inquilino && "inquilino",
    soy.mediador && "conciliador",
    soy.arbitro && "árbitro",
  ].filter(Boolean) as string[];

  // Una propuesta de acuerdo la acepta la parte del otro lado.
  const propuestaDeDueno = acuerdo ? acuerdo.por === g.administra || acuerdo.por === t.propietario : false;
  const puedoAceptar = enDisputa && !!acuerdo && ((propuestaDeDueno && soy.inquilino) || (!propuestaDeDueno && ladoDueno));
  const puedoProponer = enDisputa && (ladoDueno || soy.inquilino);

  return (
    <article className={`tarjeta estado-${g.estado}`}>
      <Casita id={Number(g.id)} estado={g.estado} />
      <header>
        <h2 className="numero-garantia">N.º {g.id}</h2>
        <span className="chip">{ESTADOS[g.estado]}</span>
        {roles.map((r) => (
          <span key={r} className="chip rol">
            Sos {r}
          </span>
        ))}
      </header>
      <p className="monto">{usdc(t.monto)} USDC</p>
      {/* El renglón se reserva para que la tarjeta no salte cuando llega el tipo de cambio. */}
      <small className="min-h-[1.55em]">{tc && `${enColones(t.monto, tc)}, ${notaCambio(tc)}`}</small>
      {g.estado === "Cerrada" && <Resultado g={g} />}
      {g.estado !== "Cerrada" && (
        <dl>
          <dt>Fin del alquiler</dt>
          <dd>{fecha(fin)}</dd>
          {g.estado !== "Creada" && g.estado !== "Cancelada" && (
            <>
              <dt>Guardado ahora</dt>
              <dd>{usdc(g.saldo)} USDC</dd>
            </>
          )}
          {g.cuotas > 0n && valor !== undefined && (
            <>
              <dt>Vale hoy en el vault</dt>
              <dd>{usdc(centavos(valor))} USDC</dd>
            </>
          )}
        </dl>
      )}
      {g.reclamado > 0n && (
        <dl>
          <dt>Reclamado</dt>
          <dd>
            {usdc(g.reclamado)} USDC
            <ul className="rubros">
              {g.rubros.map((r, i) => (
                <li key={i}>
                  {RUBRO_CORTO[r.concepto] ?? r.concepto}: {usdc(r.monto)}
                </li>
              ))}
            </ul>
          </dd>
        </dl>
      )}

      <details className="detalle">
        <summary>
          Partes y documentos <Plus size={18} aria-hidden />
        </summary>
        <dl>
          {g.administra !== t.propietario && (
            <>
              <dt>Inmobiliaria</dt>
              <dd><EnlaceCuenta cuenta={g.administra} /></dd>
            </>
          )}
          <dt>Propietario</dt>
          <dd><EnlaceCuenta cuenta={t.propietario} /></dd>
          <dt>Inquilino</dt>
          <dd><EnlaceCuenta cuenta={t.inquilino} /></dd>
          <dt>Conciliador</dt>
          <dd><EnlaceCuenta cuenta={t.mediador} /></dd>
          <dt>Árbitro</dt>
          <dd><EnlaceCuenta cuenta={t.arbitro} /></dd>
          {g.estado === "Cerrada" && (
            <>
              <dt>Fin del alquiler</dt>
              <dd>{fecha(fin)}</dd>
            </>
          )}
          {g.tarifa > 0n && (
            <>
              <dt>Tarifa</dt>
              <dd>{usdc(g.tarifa)} USDC</dd>
            </>
          )}
          {t.invertir !== undefined && (
            <>
              <dt>Mientras dura</dt>
              <dd>{t.invertir ? "Rinde en el vault" : "Quieto en el contrato"}</dd>
            </>
          )}
          {plazosDe(g).map(([que, cuanto]) => (
            <Dato key={que} que={que}>{plazoEnPalabras(cuanto)}</Dato>
          ))}
        </dl>
        <Huella que="Contrato de alquiler" hash={t.hash_contrato} />
        <Huella que="Acta de entrada" hash={t.acta_entrada} />
        {g.rubros.map((r, i) => (
          <Huella key={i} que={`Prueba de ${RUBRO_CORTO[r.concepto] ?? r.concepto}`} hash={r.prueba} />
        ))}
        {g.hash_cierre && <Huella que="Documento del cierre" hash={g.hash_cierre} />}
      </details>

      <Plazo g={g} ahora={ahora} vence={vence} />
      {g.estado === "Creada" && <HistorialDe cuenta={t.inquilino} titulo="Historial del inquilino" />}

      {acuerdo && (
        <div className="nota">
          Propuesta de acuerdo de {acuerdo.por === t.inquilino ? "el inquilino" : "la parte propietaria"}:{" "}
          <strong>{usdcExacto(acuerdo.al_propietario)} USDC</strong> al propietario, el resto al inquilino.{" "}
          <Huella que="Documento" hash={acuerdo.hash} />
        </div>
      )}

      <div className="acciones">
        {/* ---- Inicio ---- */}
        {g.estado === "Creada" && soy.inquilino && ahora >= fin && (
          <p className="nota">
            La fecha de fin de esta garantía ya pasó: no se puede depositar. Pedile a la inmobiliaria que la cancele y cree otra.
          </p>
        )}
        {g.estado === "Creada" && soy.inquilino && ahora < fin && (
          <Depositar
            g={g}
            permiso={permiso ?? 0n}
            ocupado={ocupado}
            alAprobar={() => hacer(() => accion.aprobar(yo!, t.monto))}
            alDepositar={() => hacer(() => accion.depositar(yo!, g))}
          />
        )}
        {g.estado === "Creada" && soy.administra && ahora >= fin && (
          <p className="nota">Pasó la fecha de fin y nadie depositó. Cancelala para recuperar la tarifa.</p>
        )}
        {g.estado === "Creada" && soy.administra && (
          <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.cancelar(yo!, g.id))}>
            Cancelar (vuelve la tarifa)
          </button>
        )}

        {/* ---- Activa ---- */}
        {g.estado === "Activa" && soy.administra && (
          <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.liberar(yo!, g.id))}>
            Devolver todo al inquilino
          </button>
        )}
        {g.estado === "Activa" && otroFin !== undefined && (ladoDueno || soy.inquilino) && ahora < fin && (
          <OtraFecha
            propuesta={otroFin && Number(otroFin.fin) > ahora ? otroFin : null}
            propuestaMia={!!otroFin && (otroFin.por === t.inquilino ? !!soy.inquilino : ladoDueno)}
            ocupado={ocupado}
            alProponer={(f) => hacer(() => accion.proponerFin(yo!, g.id, f))}
            alAceptar={(f) => hacer(() => accion.aceptarFin(yo!, g.id, f))}
            alDescartar={t.invertir === undefined ? undefined : () => hacer(() => accion.cancelarFin(yo!, g.id))}
          />
        )}
        {g.estado === "Activa" && soy.administra && ahora >= fin && ahora < vence.reclamo && (
          <Reclamo
            maximo={g.saldo}
            ocupado={ocupado}
            alEnviar={(rubros) => hacer(() => accion.reclamar(yo!, g.id, rubros))}
          />
        )}
        {g.estado === "Activa" && yo && ahora >= vence.reclamo && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.devolverSinReclamo(yo, g.id))}>
            Nadie reclamó: devolver el 100 % al inquilino
          </button>
        )}

        {/* ---- Reclamo ---- */}
        {g.estado === "Reclamada" && soy.inquilino && ahora < vence.respuesta && (
          <>
            <button disabled={ocupado} onClick={() => hacer(() => accion.aceptarReclamo(yo!, g.id))}>
              Aceptar el reclamo
            </button>
            <button className="secundario" disabled={ocupado} onClick={() => hacer(() => accion.disputar(yo!, g.id))}>
              Disputar: ir a conciliación
            </button>
          </>
        )}
        {g.estado === "Reclamada" && yo && ahora >= vence.respuesta && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.ejecutarReclamoFirme(yo, g.id))}>
            Sin respuesta: pagar el reclamo
          </button>
        )}

        {/* ---- Acuerdo directo, en cualquier momento de la disputa ---- */}
        {puedoAceptar && (
          <AceptarAcuerdo key={`${hex(acuerdo!.hash)}-${acuerdo!.al_propietario}-${acuerdo!.por}`} acuerdo={acuerdo!} ocupado={ocupado} alAceptar={() => hacer(() => accion.aceptarAcuerdo(yo!, g.id, acuerdo!))} />
        )}
        {puedoProponer && (
          <MontoYDocumento
            etiqueta="Para el propietario"
            maximo={g.reclamado}
            documento="el acuerdo firmado por las dos partes"
            boton={acuerdo ? "Proponer otro acuerdo" : "Proponer un acuerdo"}
            destino
            nota="La otra parte lo acepta con el mismo documento y se cierra. El resto vuelve al inquilino."
            permiteCero
            ocupado={ocupado}
            alEnviar={(m, h) => hacer(() => accion.proponerAcuerdo(yo!, g.id, m, h))}
          />
        )}

        {/* ---- Conciliación (en el contrato, "mediación") ---- */}
        {g.estado === "EnMediacion" && soy.mediador && ahora < vence.mediacion && (
          <>
            <MontoYDocumento
              etiqueta="Para el propietario, según el acta"
              maximo={g.reclamado}
              documento="el acta de acuerdo"
              boton="Registrar acta de acuerdo"
              destino
              nota="Registrás lo que las partes acordaron ante vos. Firmada por las partes y con los requisitos del art. 12, vale como cosa juzgada (Ley 7727, art. 9). El resto vuelve al inquilino."
              permiteCero
              ocupado={ocupado}
              alEnviar={(m, h) => hacer(() => accion.registrarActa(yo!, g.id, m, h))}
            />
            <MontoYDocumento
              documento="el acta sin acuerdo"
              boton="Cerrar sin acuerdo: pasa al árbitro"
              ocupado={ocupado}
              alEnviar={(_, h) => hacer(() => accion.sinAcuerdo(yo!, g.id, h))}
            />
          </>
        )}
        {g.estado === "EnMediacion" && yo && ahora >= vence.mediacion && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.pasarAArbitraje(yo, g.id))}>
            Venció la conciliación: pasar al árbitro
          </button>
        )}

        {/* ---- Arbitraje ---- */}
        {g.estado === "EnArbitraje" && soy.arbitro && ahora < vence.arbitraje && (
          <MontoYDocumento
            etiqueta="Para el propietario, según el laudo"
            maximo={g.reclamado}
            documento="el laudo firmado"
            boton="Registrar laudo"
            destino
            nota="Entre cero y lo reclamado. Contra el laudo solo caben los recursos de nulidad y de revisión (Ley 7727, arts. 58 y 64). El resto vuelve al inquilino."
            permiteCero
            ocupado={ocupado}
            alEnviar={(m, h) => hacer(() => accion.laudar(yo!, g.id, m, h))}
          />
        )}
        {g.estado === "EnArbitraje" && yo && ahora >= vence.arbitraje && (
          <button disabled={ocupado} onClick={() => hacer(() => accion.liquidarSinLaudo(yo, g.id))}>
            El árbitro no decidió: devolver todo al inquilino
          </button>
        )}
      </div>
      {!yo && g.estado !== "Cerrada" && g.estado !== "Cancelada" && (
        <small>Conectá tu wallet para ver lo que podés hacer.</small>
      )}
      <MensajeError texto={error} />
      {ultima && (
        <p className="ok" role="status">
          Listo.{" "}
          <a href={`${EXPLORADOR}/tx/${ultima}`} target="_blank" rel="noreferrer">
            Ver la transacción
          </a>
        </p>
      )}
    </article>
  );
}

/** Cómo terminó: cuánto se llevó cada uno. */
function Resultado({ g }: { g: Garantia }) {
  const total = Number(g.al_inquilino + g.al_propietario) || 1;
  // Si el vault perdió, entre los dos cobraron menos de lo que se depositó.
  const perdida = g.terminos.monto - g.al_inquilino - g.al_propietario;
  return (
    <div>
      <div className="flex h-3 gap-0.5" aria-hidden>
        <span className="bg-petroleo" style={{ width: `${(Number(g.al_inquilino) / total) * 100}%` }} />
        {g.al_propietario > 0n && <span className="flex-1 bg-luz" />}
      </div>
      <dl className="mt-3">
        <dt className="flex items-center gap-2"><i className="size-2.5 bg-petroleo" aria-hidden /> Volvió al inquilino</dt>
        <dd className="font-semibold">{usdc(centavos(g.al_inquilino))} USDC</dd>
        <dt className="flex items-center gap-2"><i className="size-2.5 bg-luz" aria-hidden /> Cobró el propietario</dt>
        <dd className="font-semibold">{usdc(g.al_propietario)} USDC</dd>
      </dl>
      {g.rendimiento > 0n && (
        <p className="mt-2 text-[0.93rem] text-suave">De lo que volvió, {usdc(centavos(g.rendimiento))} USDC son lo que rindió el depósito en el vault.</p>
      )}
      {perdida >= 100_000n && (
        <p className="mt-2 text-[0.93rem] text-suave">El vault perdió {usdc(centavos(perdida))} USDC mientras el depósito estuvo invertido.</p>
      )}
    </div>
  );
}

function Plazo({ g, ahora, vence }: { g: Garantia; ahora: number; vence: Record<string, number> }) {
  const fin = Number(g.terminos.fin);
  const linea = (texto: string, hasta: number) =>
    hasta > ahora ? `${texto}: quedan ${duracion(hasta - ahora)}` : `${texto}: venció`;
  const textos: Partial<Record<Estado, string>> = {
    Activa: ahora < fin ? linea("Fin del alquiler", fin) : linea("Plazo para reclamar", vence.reclamo),
    Reclamada: linea("Plazo para responder", vence.respuesta),
    EnMediacion: linea("Plazo de la conciliación", vence.mediacion),
    EnArbitraje: linea("Plazo del árbitro", vence.arbitraje),
  };
  const texto = textos[g.estado];
  return texto ? <p className="plazo">{texto}</p> : null;
}

/**
 * Un monto (opcional) y un documento del que solo se guarda la huella. Sirve
 * para reclamar, proponer un acuerdo, registrar un acta o un laudo.
 */
function MontoYDocumento(p: {
  etiqueta?: string;
  maximo?: bigint;
  documento: string;
  boton: string;
  nota?: string;
  permiteCero?: boolean;
  /** Muestra en el botón el monto que se va a firmar, tal como se leyó. */
  destino?: boolean;
  ocupado: boolean;
  alEnviar: (monto: bigint, hash: Uint8Array) => void;
}) {
  const [monto, setMonto] = useState("");
  const [archivo, setArchivo] = useState<File>();
  /** Mientras se calcula la huella, para que un doble clic no mande dos transacciones. */
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string>();
  const leido = aUnidad(monto);
  async function enviar() {
    let m = 0n;
    if (p.etiqueta) {
      if (leido === null) return setError(NO_SE_ENTIENDE);
      const minimo = p.permiteCero ? 0n : 1n;
      if (leido < minimo || leido > (p.maximo ?? 0n))
        return setError(`Un monto entre ${p.permiteCero ? "0" : "más de 0"} y ${usdcExacto(p.maximo ?? 0n)} USDC.`);
      m = leido;
    }
    if (!archivo) return setError(`Subí ${p.documento}. Solo se guarda su huella.`);
    setError(undefined);
    setLeyendo(true);
    try {
      p.alEnviar(m, await huella(archivo));
    } catch {
      setError(NO_SE_LEE);
    } finally {
      setLeyendo(false);
    }
  }
  return (
    <div className="subform">
      {p.etiqueta && (
        <label className="archivo">
          <small>{p.etiqueta}, en USDC</small>
          <input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
        </label>
      )}
      <label className="archivo">
        <small>{p.documento[0].toUpperCase() + p.documento.slice(1)}</small>
        <input type="file" onChange={(e) => setArchivo(e.target.files?.[0])} />
      </label>
      {enPrueba() && !archivo && (
        <button type="button" className="secundario" onClick={() => setArchivo(documentoDeEjemplo(p.documento))}>
          Usar un documento de ejemplo
        </button>
      )}
      {archivo && <small>Documento: {archivo.name}</small>}
      <button disabled={p.ocupado || leyendo} onClick={enviar}>
        {p.boton}
        {p.destino && leido !== null && `: ${usdcExacto(leido)} USDC al propietario`}
      </button>
      {p.nota && <small>{p.nota}</small>}
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

/** Salida anticipada o prórroga: una parte propone la fecha y la otra la firma. */
function OtraFecha(p: {
  propuesta: FinPropuesto | null;
  propuestaMia: boolean;
  ocupado: boolean;
  alProponer: (fin: bigint) => void;
  alAceptar: (fin: bigint) => void;
  /** Los despliegues anteriores no dejan dar de baja una propuesta. */
  alDescartar?: () => void;
}) {
  const [cuando, setCuando] = useState("");
  const [error, setError] = useState<string>();
  function proponer() {
    const seg = Math.floor(new Date(cuando).getTime() / 1000);
    if (!Number.isFinite(seg) || seg <= Date.now() / 1000) return setError("Elegí una fecha que todavía no pasó.");
    setError(undefined);
    p.alProponer(BigInt(seg));
  }
  return (
    <div className="subform">
      {p.propuesta && (
        <p className="nota">
          {p.propuestaMia ? "Propusiste" : "La otra parte propone"} terminar el alquiler el{" "}
          <strong>{fecha(p.propuesta.fin)}</strong>{p.propuestaMia && " (falta la firma de la otra parte)"}
        </p>
      )}
      {p.propuesta && !p.propuestaMia && (
        <button disabled={p.ocupado} onClick={() => p.alAceptar(p.propuesta!.fin)}>
          Firmar la fecha nueva
        </button>
      )}
      {p.propuesta && p.alDescartar && (
        <button className="secundario" disabled={p.ocupado} onClick={p.alDescartar}>
          {p.propuestaMia ? "Retirar mi propuesta" : "Rechazar la propuesta"}
        </button>
      )}
      <label className="archivo">
        <small>Cambiar la fecha de fin: antes (salida anticipada) o después (prórroga)</small>
        <input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} />
      </label>
      <button className="secundario" disabled={p.ocupado || !cuando} onClick={proponer}>
        Proponer esta fecha
      </button>
      <small>Vale solo si firman las dos partes.</small>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

/** Un rubro del reclamo mientras se completa. */
type Fila = { id: number; concepto: Concepto; monto: string; archivo?: File };

/**
 * El reclamo por rubros: cada uno con su concepto, su monto y su prueba. Solo
 * se guarda la huella de cada prueba.
 */
function Reclamo(p: { maximo: bigint; ocupado: boolean; alEnviar: (rubros: Rubro[]) => void }) {
  const [filas, setFilas] = useState<Fila[]>([{ id: 1, concepto: "Danos", monto: "" }]);
  const ultimoId = useRef(1);
  /** Mientras se calculan las huellas, para que un doble clic no mande dos transacciones. */
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string>();
  const cambiar = (id: number, f: Partial<Fila>) => setFilas((fs) => fs.map((x) => (x.id === id ? { ...x, ...f } : x)));
  const montos = filas.map((f) => aUnidad(f.monto));
  const total = montos.reduce<bigint>((a, m) => a + (m ?? 0n), 0n);

  async function enviar() {
    if (filas.some((f, i) => f.monto.trim() && montos[i] === null)) return setError(NO_SE_ENTIENDE);
    if (montos.some((m) => m === null || m <= 0n)) return setError("Cada rubro necesita un monto mayor a 0.");
    if (total > p.maximo) return setError(`El total no puede pasar de ${usdcExacto(p.maximo)} USDC.`);
    if (filas.some((f) => !f.archivo)) return setError("Cada rubro necesita su prueba. Solo se guarda su huella.");
    setError(undefined);
    setLeyendo(true);
    try {
      const rubros = await Promise.all(
        filas.map(async (f, i) => ({ concepto: f.concepto, monto: montos[i]!, prueba: await huella(f.archivo!) })),
      );
      if (new Set(rubros.map((r) => hex(r.prueba))).size < rubros.length)
        return setError("Cada rubro necesita su propia prueba: subiste el mismo archivo más de una vez.");
      p.alEnviar(rubros);
    } catch {
      setError(NO_SE_LEE);
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <div className="subform">
      <small>
        Reclamá por rubro, cada uno con su prueba: recibos de agua o luz, fotos comparadas con el acta de entrada,
        facturas. El desgaste normal no se cobra.
      </small>
      {filas.map((f, i) => (
        <div key={f.id} className="rubro">
          <select aria-label={`Rubro ${i + 1}`} value={f.concepto} onChange={(e) => cambiar(f.id, { concepto: e.target.value as Concepto })}>
            {(Object.keys(CONCEPTOS) as Concepto[]).map((c) => (
              <option key={c} value={c}>
                {CONCEPTOS[c]}
              </option>
            ))}
          </select>
          <input
            placeholder="Monto (USDC)"
            aria-label={`Monto del rubro ${i + 1}`}
            value={f.monto}
            onChange={(e) => cambiar(f.id, { monto: e.target.value })}
            inputMode="decimal"
          />
          <input type="file" aria-label={`Prueba del rubro ${i + 1}`} onChange={(e) => cambiar(f.id, { archivo: e.target.files?.[0] })} />
          {f.archivo && <small className="col-span-full">Prueba: {f.archivo.name}</small>}
          {filas.length > 1 && (
            <button type="button" className="secundario" onClick={() => setFilas((fs) => fs.filter((x) => x.id !== f.id))}>
              Quitar
            </button>
          )}
        </div>
      ))}
      {enPrueba() && filas.some((f) => !f.archivo) && (
        <button
          type="button"
          className="secundario"
          onClick={() =>
            setFilas((fs) => fs.map((f) => f.archivo ? f : { ...f, archivo: documentoDeEjemplo(`prueba ${f.id}`) }))
          }
        >
          Usar pruebas de ejemplo
        </button>
      )}
      {filas.length < 10 && (
        <button
          type="button"
          className="secundario"
          onClick={() => {
            const id = ++ultimoId.current;
            setFilas((fs) => [...fs, { id, concepto: "Servicios", monto: "" }]);
          }}
        >
          Agregar rubro
        </button>
      )}
      <button disabled={p.ocupado || leyendo} onClick={enviar}>
        Reclamar {usdcExacto(total)} USDC
      </button>
      <small>Lo que no reclames vuelve al inquilino en el acto.</small>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

/** Compara un archivo con una huella guardada en el contrato. */
function Comprobar(p: {
  texto: string;
  hash: Uint8Array;
  /** El documento de ejemplo que cargó la inmobiliaria de la prueba. */
  ejemplo: string;
  alRevisar: (coincide?: boolean) => void;
}) {
  const [coincide, setCoincide] = useState<boolean>();
  async function revisar(archivo?: File) {
    const r = archivo ? hex(await huella(archivo)) === hex(p.hash) : undefined;
    setCoincide(r);
    p.alRevisar(r);
  }
  return (
    <div className="subform">
      <label className="archivo">
        <small>{p.texto}</small>
        <input type="file" onChange={(e) => revisar(e.target.files?.[0])} />
      </label>
      {enPrueba() && coincide === undefined && (
        <button type="button" className="secundario" onClick={() => revisar(documentoDeEjemplo(p.ejemplo))}>
          Usar el de ejemplo: {p.ejemplo}
        </button>
      )}
      {coincide === true && <span className="ok" role="status">Es el mismo documento.</span>}
      {coincide === false && (
        <span className="error" role="alert">Ese archivo no es el que cargó la inmobiliaria. No deposites.</span>
      )}
    </div>
  );
}

const NO_SE_LEE = "No pudimos leer el archivo. Elegilo de nuevo.";
const NO_SE_ENTIENDE = "No se entiende el monto. Usá coma para los centavos, por ejemplo 1.200,50.";

/** Los plazos que fija cada garantía, en segundos. */
const plazosDe = (g: Garantia): [string, number][] => [
  ["Para reclamar, después del fin", Number(g.terminos.plazos.reclamo)],
  ["Para responder un reclamo", Number(g.terminos.plazos.respuesta)],
  ["Para la conciliación", Number(g.terminos.plazos.mediacion)],
  ["Para que decida el árbitro", Number(g.terminos.plazos.arbitraje)],
];

const Dato = ({ que, children }: { que: string; children: ReactNode }) => (
  <>
    <dt>{que}</dt>
    <dd>{children}</dd>
  </>
);

/** Una huella entera: abreviada no sirve para comparar. */
const Huella = ({ que, hash }: { que: string; hash: Uint8Array }) => (
  <small className="mt-2 block">
    {que}
    <code className="huella mt-0!">{hex(hash)}</code>
  </small>
);

function EnlaceCuenta({ cuenta, entera, contrato }: { cuenta: string; entera?: boolean; contrato?: boolean }) {
  return (
    <a
      className={entera ? "huella mt-0!" : undefined}
      href={`${EXPLORADOR}/${contrato ? "contract" : "account"}/${cuenta}`}
      target="_blank"
      rel="noreferrer"
    >
      {entera ? cuenta : corta(cuenta)}
    </a>
  );
}

/**
 * Lo último que ve el inquilino antes de poner la plata: todo lo que va a
 * firmar, con las direcciones enteras y los plazos en palabras. La cuenta que
 * administra no entra en los términos firmados, por eso va primera y con aviso.
 */
function Depositar(p: { g: Garantia; permiso: bigint; ocupado: boolean; alAprobar: () => void; alDepositar: () => void }) {
  const t = p.g.terminos;
  const [contrato, setContrato] = useState<boolean>();
  const [acta, setActa] = useState<boolean>();
  const noCoincide = contrato === false || acta === false;
  const respuesta = Number(t.plazos.respuesta);
  const cuentas: [string, string][] = [
    ["Propietario", t.propietario],
    ["Conciliador", t.mediador],
    ["Árbitro", t.arbitro],
  ];
  return (
    <div className="subform antes-de-firmar">
      <h3>Antes de depositar, revisá</h3>
      <div>
        <small>{p.g.administra === t.propietario ? "La creó y la administra el propietario" : "La creó y la administra"}</small>
        <EnlaceCuenta cuenta={p.g.administra} entera />
        <small className="mt-1 block">
          Pedile esta dirección a tu inmobiliaria por otro medio y compará que sea la misma. Es la única cuenta que puede
          reclamar o devolverte antes.
        </small>
      </div>
      {cuentas.map(([que, cuenta]) => (
        <div key={que}>
          <small>{que}</small>
          <EnlaceCuenta cuenta={cuenta} entera />
        </div>
      ))}
      <dl>
        <Dato que="Depositás">{usdcExacto(t.monto)} USDC</Dato>
        <Dato que="El alquiler termina">{fecha(t.fin)}</Dato>
        {plazosDe(p.g).map(([que, cuanto]) => (
          <Dato key={que} que={que}>{plazoEnPalabras(cuanto)}</Dato>
        ))}
      </dl>
      {respuesta < RESPUESTA_CORTA && (
        <p className="nota">
          Si te reclaman, vas a tener solo <strong>{plazoEnPalabras(respuesta)}</strong> para responder. Si no respondés a
          tiempo, el reclamo se paga entero. Con plata de verdad, no aceptes menos de 3 días.
        </p>
      )}
      {t.invertir !== undefined && (
        <p className="nota">
          {t.invertir
            ? "Tu depósito va a rendir en el vault. El interés es tuyo y, si el vault pierde, la pérdida también."
            : "Tu depósito queda quieto en el contrato: no gana interés ni puede perder valor."}
        </p>
      )}
      <Comprobar
        texto="Subí el contrato de alquiler que firmaste, para comprobar que es el mismo"
        hash={t.hash_contrato}
        ejemplo="contrato de alquiler"
        alRevisar={setContrato}
      />
      <Comprobar
        texto="Subí el acta de entrada que firmaste"
        hash={t.acta_entrada}
        ejemplo="acta de entrada"
        alRevisar={setActa}
      />
      <small>
        La plata va al contrato <EnlaceCuenta cuenta={CONTRACT_ID} contrato />. Si algo no es lo que acordaron, no deposites y
        pedí que la creen de nuevo.
      </small>
      <button disabled={p.ocupado || noCoincide || p.permiso >= t.monto} onClick={p.alAprobar}>
        1. Aprobar {usdcExacto(t.monto)} USDC
      </button>
      <button disabled={p.ocupado || noCoincide || p.permiso < t.monto} onClick={p.alDepositar}>
        2. Depositar
      </button>
    </div>
  );
}

/** Para aceptar, se sube el mismo documento: así se comprueba que es el que firmó. */
function AceptarAcuerdo(p: { acuerdo: Acuerdo; ocupado: boolean; alAceptar: () => void }) {
  const [coincide, setCoincide] = useState<boolean>();
  async function revisar(archivo?: File) {
    setCoincide(archivo ? hex(await huella(archivo)) === hex(p.acuerdo.hash) : undefined);
  }
  return (
    <div className="subform">
      <label className="archivo">
        <small>Subí el acuerdo que firmaste para comprobar que es el mismo</small>
        <input type="file" onChange={(e) => revisar(e.target.files?.[0])} />
      </label>
      {enPrueba() && coincide === undefined && (
        <button
          type="button"
          className="secundario"
          onClick={() => revisar(documentoDeEjemplo("el acuerdo firmado por las dos partes"))}
        >
          Usar el acuerdo de ejemplo
        </button>
      )}
      {coincide === false && <span className="error" role="alert">Ese documento no es el de la propuesta.</span>}
      <button disabled={p.ocupado || !coincide} onClick={p.alAceptar}>
        Aceptar el acuerdo: {usdcExacto(p.acuerdo.al_propietario)} USDC al propietario
      </button>
    </div>
  );
}
