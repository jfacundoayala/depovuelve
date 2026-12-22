import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { ArrowDownToLine, ArrowUpFromLine, ExternalLink, TrendingUp } from "lucide-react";
import { Edificio, PISOS, encendidos } from "../ui/Edificio";
import { Filas } from "../ui/Filas";
import { LimiteDeError } from "../ui/LimiteDeError";
import { MensajeError } from "../ui/MensajeError";
import { ListaPestanas, Panel, Pestana, Pestanas } from "../ui/pestanas";
import { Ciudad } from "../ui/Ciudad";
import { PrecioVivo, usePool } from "../ui/PrecioVivo";
import { Simulador, serieDe } from "../ui/Simulador";
import { EXPLORADOR, aUnidad, corta, fecha, lectura, mensajeDeError, porciento, sinLineaEsCero, usdc } from "../stellar";
import {
  INVERSOR_ID, PUENTE_ID, VAULT_ID, apyEstimado, centavos, gananciaAnual, movimientosVault, preciosPorAccrue, sharesPor, vault, type EstadoVault, type MovimientoVault, type Posicion,
} from "../dominio/vault";
import { enMeses } from "../dominio/simulador";

const GraficoPrecio = lazy(() => import("../ui/grafico"));

/** `de`: la cuenta de la que son la posición y el saldo. */
type Datos = { de?: string; estado: EstadoVault; precio: bigint; admin: string; posicion?: Posicion; saldo?: bigint };
type Props = { yo?: string; version: number; alCambiar: () => void; alProbar?: () => void };

/** Cada cuánto se vuelve a leer, para ver subir la posición sin recargar. */
const CADA_MS = 6_000;

const RIESGOS = [
  ["El vault falla", "El inversor lo llama con try_ y avisa el motivo. La red deshace la operación entera, también tu transferencia: la plata queda donde estaba."],
  ["Alguien infla el precio", "Mandarle tokens al vault no mueve el precio, y nadie puede quedar con menos de una share. Así se corta el ataque que más se repite en vaults."],
  ["El admin desaparece", "Deja de rendir, pero no toca lo tuyo. Solo puede sumar interés: no hay pausa ni cambio de contrato, y retirás cuando querés."],
  ["Circle congela el USDC", "Esto no lo frena el contrato. Es un riesgo del token, y lo aceptás al usar USDC."],
];

/** Cuando el número cambia, corre hasta el valor nuevo. La primera lectura aparece de una. */
function useContador(destino: bigint | undefined): bigint | undefined {
  const [visto, setVisto] = useState(destino);
  const previo = useRef(destino);
  useEffect(() => {
    const desde = previo.current;
    previo.current = destino;
    if (destino === undefined || desde === undefined || desde === destino || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisto(destino);
      return;
    }
    const inicio = performance.now();
    let cuadro = requestAnimationFrame(function paso(ahora) {
      const t = Math.min(1, (ahora - inicio) / 1300);
      const avance = BigInt(Math.round((1 - (1 - t) ** 3) * 10_000));
      setVisto(t === 1 ? destino : desde + ((destino - desde) * avance) / 10_000n);
      if (t < 1) cuadro = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [destino]);
  return visto;
}

/** Lleva al vault que presta en Blend, con su precio corriendo. */
function BandaBlend() {
  const pool = usePool();
  return (
    <section className="bg-noche text-white">
      <div className="mx-auto grid max-w-[74rem] items-center gap-x-14 gap-y-9 px-6 py-14 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h2>Y ahora, con interés de un mercado</h2>
          <p className="mt-3 max-w-[52ch] text-lg text-niebla">
            Un segundo vault presta los USDC en Blend. Ahí no hay admin: el interés lo pagan los que piden prestado, y la share sube
            cada segundo.
          </p>
          <a className="boton boton-luz mt-7 inline-block" href="#/blend">
            Ver el vault con Blend
          </a>
        </div>
        <p>
          <span className="block text-niebla">Una share vale ahora</span>
          <PrecioVivo pool={pool} className="cifra-grande mt-2 block text-[clamp(2.6rem,6vw,4.4rem)] text-luz" />
        </p>
      </div>
    </section>
  );
}

/** Invertir en el vault y ver cuánto rinde. */
export function Rendimiento({ yo, version, alCambiar, alProbar }: Props) {
  const [leidos, setLeidos] = useState<Datos>();
  // Al cambiar de cuenta, lo de la anterior no se muestra ni se usa: queda solo lo del vault.
  const esMio = leidos?.de === yo;
  const datos: Datos | undefined = leidos && !esMio ? { ...leidos, posicion: undefined, saldo: undefined } : leidos;
  const [movs, setMovs] = useState<MovimientoVault[]>();
  const [movsFallo, setMovsFallo] = useState(false);
  // La simulación de la portada: arranca apagada y se enciende una sola vez, al abrir.
  const [mes, setMes] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 6 : 0));
  const [ritmo, setRitmo] = useState(5);
  const tocado = useRef(false);
  const serie = useMemo(() => serieDe(ritmo), [ritmo]);
  const elegirMes = (n: number) => {
    tocado.current = true;
    setMes(n);
  };
  useEffect(() => {
    const reloj = setInterval(() => {
      setMes((m) => {
        if (tocado.current || m >= 6) {
          clearInterval(reloj);
          return m;
        }
        return m + 1;
      });
    }, 260);
    return () => clearInterval(reloj);
  }, []);
  const [reparto, setReparto] = useState<{ garantias: bigint; personas: bigint }>();
  const [todos, setTodos] = useState(false);
  const [monto, setMonto] = useState("100");
  const [porcentaje, setPorcentaje] = useState("5");
  const [ocupado, setOcupado] = useState<"invertir" | "retirar" | "accrue">();
  const [error, setError] = useState<string>();
  /** Aparte de `error`: se borra sola cuando la lectura se recupera. */
  const [errorLectura, setErrorLectura] = useState<string>();
  const [hecho, setHecho] = useState<{ texto: string; hash: string }>();
  const desplegado = !!VAULT_ID && !!INVERSOR_ID;

  const cargar = useCallback(async (): Promise<Datos> => {
    const [estado, precio, admin, posicion, saldo] = await Promise.all([
      vault.estado(),
      vault.precio(),
      vault.admin(),
      yo ? vault.posicion(yo) : undefined,
      // Una cuenta que no acepta USDC no tiene saldo para leer.
      yo ? lectura.saldoUsdc(yo).catch(sinLineaEsCero) : undefined,
    ]);
    return { de: yo, estado, precio, admin, posicion, saldo };
  }, [yo]);

  useEffect(() => {
    setError(undefined);
    setErrorLectura(undefined);
    setHecho(undefined);
  }, [yo]);

  useEffect(() => {
    if (!desplegado) return;
    let vivo = true;
    const leer = (avisar: boolean) =>
      cargar()
        .then((d) => {
          if (!vivo) return;
          setLeidos(d);
          setErrorLectura(undefined);
        })
        .catch((e) => vivo && avisar && setErrorLectura(mensajeDeError(e)));
    void leer(true);
    const reloj = setInterval(() => void leer(false), CADA_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [cargar, desplegado, version]);

  const accrues = datos?.estado.accrues ?? 0;
  const leido = !!datos;
  useEffect(() => {
    // Espera la primera lectura: si no, pide el historial dos veces, con 0 accrues y con los reales.
    if (!leido) return;
    let vivo = true;
    movimientosVault()
      .then((m) => {
        if (!vivo) return;
        setMovs(m);
        setMovsFallo(false);
      })
      .catch(() => {
        if (!vivo) return;
        setMovs((antes) => antes ?? []);
        setMovsFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [leido, version, accrues]);

  const activos = datos?.estado.activos;
  const circulan = datos?.estado.shares;
  useEffect(() => {
    if (!activos || !circulan) return setReparto(undefined);
    let vivo = true;
    Promise.all([vault.sharesDe(PUENTE_ID), vault.sharesDe(INVERSOR_ID)])
      .then(([g, q]) => vivo && setReparto({ garantias: (g * activos) / circulan, personas: (q * activos) / circulan }))
      .catch(() => vivo && setReparto(undefined));
    return () => {
      vivo = false;
    };
  }, [activos, circulan]);

  const p = datos?.posicion;
  const valor = useContador(p?.valor);
  const precio = useContador(datos?.precio);
  const apy = datos && apyEstimado(datos.precio, accrues);

  async function hacer(que: NonNullable<typeof ocupado>, f: () => Promise<{ hash: string }>, listo: string) {
    setOcupado(que);
    setError(undefined);
    setHecho(undefined);
    try {
      const { hash } = await f();
      setHecho({ texto: listo, hash });
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(undefined);
    }
  }

  function invertir(e: FormEvent) {
    e.preventDefault();
    const n = aUnidad(monto);
    if (!yo || !n) return setError("Escribí un monto mayor que cero, por ejemplo 100.");
    if (datos?.saldo !== undefined && n > datos.saldo) return setError("No te alcanza el saldo de USDC.");
    void hacer("invertir", () => vault.invertir(yo, n), `Invertiste ${usdc(n)} USDC.`);
  }

  function retirar() {
    if (yo && p) void hacer("retirar", () => vault.retirar(yo, p.shares), "Retiraste toda tu posición.");
  }

  function rendir(e: FormEvent) {
    e.preventDefault();
    const n = Number(porcentaje);
    if (!yo || !Number.isInteger(n) || n < 1 || n > 100) return setError("El porcentaje es un entero entre 1 y 100.");
    void hacer("accrue", () => vault.accrue(yo, n), `El vault rindió ${n} %.`);
  }

  const n = encendidos(accrues);
  const precioReal = datos?.precio;
  const puntos = useMemo(() => (precioReal !== undefined && movs ? preciosPorAccrue(movs, accrues, precioReal) : undefined), [precioReal, movs, accrues]);
  const aInvertir = aUnidad(monto);
  const esAdmin = !!datos && yo === datos.admin;
  const pct = BigInt(Math.max(0, Math.trunc(Number(porcentaje)) || 0));
  const costo = datos ? (datos.estado.activos * pct) / 100n : 0n;
  const precioDespues = datos && datos.estado.shares > 0n ? ((datos.estado.activos + costo) * 10_000_000n) / datos.estado.shares : 10_000_000n;
  const invirtio = !!p && p.shares > 0n;

  /** El piso que se toca: en el ejemplo cada uno es un mes y la planta baja, el mes 0. */
  function tocarPiso(e: PointerEvent<HTMLDivElement>) {
    if (e.type === "pointermove" && (e.pointerType !== "mouse" || e.buttons !== 1)) return;
    const caja = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - caja.top) / caja.height) * 616;
    elegirMes(Math.min(PISOS, Math.max(0, Math.ceil((560 - y) / 40))));
  }
  const cifras: [string, string][] = [
    ["Precio por share", datos ? usdc(precio ?? datos.precio, 4) : "…"],
    ["APY estimado", !datos ? "…" : apy === undefined ? "Sin datos" : porciento(apy)],
    ["Total en el vault", datos ? `${usdc(centavos(datos.estado.activos))} USDC` : "…"],
    invirtio && p
      ? ["Ganarías en un año", apy === undefined ? "Sin datos" : `+${usdc(gananciaAnual(p.valor, apy))}`]
      : ["Veces que rindió", datos ? String(accrues) : "…"],
  ];
  const franja = (
    <div className="relative bg-noche">
      <div className="mx-auto max-w-[74rem] px-6 pt-6 pb-7">
        <h2 className="text-lg! font-normal! tracking-normal! text-niebla">Hoy, en Testnet</h2>
        <dl className="mt-3 grid! grid-cols-2 gap-x-6! gap-y-5! md:grid-cols-4">
          {cifras.map(([que, cuanto]) => (
            <div key={que}>
              <dt className="text-base text-niebla!">{que}</dt>
              <dd className="text-left! text-2xl whitespace-nowrap">{cuanto}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-[0.95rem] text-niebla">
          {datos && apy === undefined
            ? "El APY aparece cuando el vault rinde por primera vez."
            : "El APY cuenta cada accrue como un año y supone que el ritmo sigue igual. Es una simulación, no una promesa."}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {desplegado && !yo ? (
        <section className="escena-noche">
          <div className="cielo">
          <Ciudad meses={mes} />
          <div className="relative mx-auto grid max-w-[74rem] items-end gap-x-10 px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
            <div className="self-center pt-12 pb-8 lg:pt-16 lg:pb-14">
              <h1 className="cifra-grande text-[clamp(3rem,6.6vw,5.4rem)]! leading-[0.98]! tracking-[-0.05em]!">Que tu plata no quede a oscuras</h1>
              <p className="mt-6 max-w-[40ch] text-xl text-[#eaf1f2]">
                Invertís USDC y recibís shares. Cada mes se enciende un piso y tus shares valen un poco más. El ejemplo usa un 5&nbsp;% por año.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button className="boton-luz" disabled={!alProbar} onClick={alProbar}>
                  Probar sin billetera
                </button>
                <a className="boton boton-vidrio" href="#/como">
                  Ver las garantías
                </a>
              </div>
              <MensajeError texto={errorLectura} clase="mt-4 text-[#ffd0c8]" />
            </div>

            <figure className="mx-auto w-full max-w-[19rem] pt-6 lg:mr-0 lg:max-w-[28rem] lg:pt-10">
              <figcaption className="cartelito">En este ejemplo, cada piso es un mes</figcaption>
              <div className="edificio-vivo" onPointerDown={tocarPiso} onPointerMove={tocarPiso}>
                <Edificio noche veces={mes} className="w-full" />
                <p className="cartel" style={{ top: `${((mes === 0 ? 590 : 580 - mes * 40) / 616) * 100}%` }}>
                  <strong>{usdc(centavos(serie[mes].valor))}</strong>
                  <span>{mes === 0 ? "al depositar" : `en ${enMeses(mes)}`}</span>
                </p>
              </div>
            </figure>
          </div>
          </div>
          <div className="piso-calle">
            <div className="mx-auto flex max-w-[74rem] flex-wrap items-center justify-between gap-x-10 gap-y-3 px-6 py-5">
              <label className="min-w-[min(100%,24rem)] flex-1 text-white">
                <span className="font-normal">
                  Tocá un piso o mové los meses. Ejemplo, no una promesa: 100 USDC al {ritmo}&nbsp;% por año son <output className="font-semibold text-luz">{usdc(centavos(serie[mes].valor))}</output>
                </span>
                <input type="range" min={0} max={PISOS} value={mes} aria-valuetext={enMeses(mes)} onChange={(e) => elegirMes(Number(e.target.value))} />
              </label>
            </div>
          </div>
          {franja}
        </section>
      ) : (
      <section className="escena-noche">
          <div className="cielo">
          <Ciudad meses={accrues} />
        <div className="relative mx-auto grid max-w-[74rem] items-end gap-x-8 px-6 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_13rem_19rem] xl:grid-cols-[minmax(0,1fr)_19rem_21.5rem]">
          <div className="self-start pt-12 pb-6 lg:pt-20">
            <h1 className={invirtio ? "text-xl! font-normal! tracking-normal! text-niebla" : "cifra-grande text-[clamp(2.6rem,6.2vw-1.2rem,3.9rem)]! tracking-[-0.045em]!"}>
              {invirtio ? "Tu plata en el vault" : "Que tu plata no quede a oscuras"}
            </h1>
            {invirtio ? (
              <>
                <p className="cifra-grande mt-2 -ml-1 text-[clamp(4.6rem,9vw,7rem)]">{usdc(centavos(valor ?? p.valor))}</p>
                <p className="mt-4 max-w-[34ch] text-xl text-[#d5e2e4]">
                  Pusiste {usdc(p.invertido)} USDC, tenés {usdc(p.shares)} shares y ganaste <strong className="font-semibold text-luz">{usdc(centavos(p.ganancia))}</strong>.
                </p>
              </>
            ) : (
              <p className="mt-5 max-w-[38ch] text-lg text-niebla">
                Invertís USDC y recibís shares. Cada vez que el vault rinde se enciende un piso, y tus shares valen más.
              </p>
            )}
          </div>

          <figure className="order-last mx-auto w-full max-w-[17rem] md:order-none md:max-w-none md:pt-10">
            <figcaption className="cartelito">
              {accrues > 0 && `Rindió ${accrues} ${accrues === 1 ? "vez" : "veces"}. `}
              Cada piso es un accrue, y el APY cuenta cada uno como un año
            </figcaption>
            <Edificio
              noche
              veces={accrues}
              className="w-full"
              titulo={`Edificio de ${PISOS} pisos con ${n} ${n === 1 ? "encendido" : "encendidos"}, uno por cada vez que rindió el vault`}
            />
          </figure>

          <div className="mb-10 self-center rounded-[18px] bg-white p-6 text-tinta md:col-span-2 lg:col-span-1 lg:my-9">
            {!desplegado ? (
              <p>El vault todavía no está desplegado en Testnet.</p>
            ) : !datos || !esMio ? (
              <p className="min-h-[22rem]">{errorLectura ?? "Leyendo el vault…"}</p>
            ) : (
              <Pestanas defaultValue="invertir">
                <ListaPestanas aria-label="Qué querés hacer">
                  <Pestana value="invertir">Invertir</Pestana>
                  <Pestana value="retirar">Retirar</Pestana>
                  {esAdmin && <Pestana value="accrue">Accrue</Pestana>}
                </ListaPestanas>
                <Panel value="invertir">
                  <form onSubmit={invertir}>
                    <label>
                      Monto en USDC
                      <input className="text-2xl! font-semibold tabular-nums" value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
                    </label>
                    <p className="mt-2 flex items-center justify-between gap-3 text-[0.95rem] text-suave">
                      Disponible {usdc(datos.saldo ?? 0n)}
                      <button
                        type="button"
                        className="bg-transparent! p-0! font-semibold text-petroleo hover:underline"
                        onClick={() => setMonto(usdc(datos.saldo ?? 0n, 7).replace(/,?0+$/, "") || "0")}
                      >
                        Usar todo
                      </button>
                    </p>
                    {datos.saldo === 0n && !invirtio && (
                      <p className="mt-2 text-[0.95rem]">
                        <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
                          Pedir USDC de prueba a Circle (red Stellar)
                        </a>
                      </p>
                    )}
                    <Filas
                      filas={[
                        ["Recibís", aInvertir ? `${usdc(sharesPor(aInvertir, datos.estado))} shares` : "…"],
                        ["Tu posición pasa a", aInvertir ? `${usdc(centavos((p?.valor ?? 0n) + aInvertir))} USDC` : "…"],
                        ["Ganaría en un año", !aInvertir ? "…" : apy === undefined ? "Sin datos" : `+${usdc(gananciaAnual(aInvertir, apy))} USDC`],
                      ]}
                    />
                    <button className="mt-4 w-full" disabled={!!ocupado}>
                      {ocupado === "invertir" ? "Invirtiendo…" : aInvertir ? `Invertir ${usdc(aInvertir, aInvertir % 10_000_000n ? 2 : 0)} USDC` : "Invertir"}
                    </button>
                  </form>
                </Panel>
                <Panel value="retirar">
                  {invirtio ? (
                    <>
                      <Filas filas={[["Devolvés", `${usdc(p.shares)} shares`], ["Cobrás", `${usdc(centavos(p.valor))} USDC`], ["De ganancia", `${usdc(centavos(p.ganancia))} USDC`]]} />
                      <button className="mt-4 w-full" disabled={!!ocupado} onClick={retirar}>
                        {ocupado === "retirar" ? "Retirando…" : "Retirar todo"}
                      </button>
                    </>
                  ) : (
                    <p className="text-suave">Todavía no invertiste, así que no hay nada para retirar.</p>
                  )}
                </Panel>
                {esAdmin && (
                  <Panel value="accrue">
                    <form onSubmit={rendir}>
                      <label>
                        Cuánto rinde, en %
                        <input className="text-2xl! font-semibold tabular-nums" value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} inputMode="numeric" />
                      </label>
                      <Filas
                        filas={[
                          ["Ponés de interés", `${usdc(costo)} USDC`],
                          ["El precio pasa a", usdc(precioDespues, 4)],
                        ]}
                      />
                      <button className="mt-4 w-full" disabled={!!ocupado}>
                        {ocupado === "accrue" ? "Rindiendo…" : "Correr accrue"}
                      </button>
                      <p className="mt-3 text-[0.95rem] text-suave">Solo lo ve y lo puede firmar el admin del vault.</p>
                    </form>
                  </Panel>
                )}
              </Pestanas>
            )}
            <div aria-live="polite">
              {hecho && (
                <p className="ok mt-4">
                  {hecho.texto}{" "}
                  <a href={`${EXPLORADOR}/tx/${hecho.hash}`} target="_blank" rel="noreferrer">
                    Ver la transacción
                  </a>
                </p>
              )}
              {esMio && <MensajeError texto={error ?? errorLectura} clase="error mt-4" />}
            </div>
          </div>
        </div>
        </div>
        {desplegado && franja}
      </section>
      )}

      <section className="franja">
        <h2>Tenés las mismas shares, pero cada una vale más</h2>
        <p className="mt-3 mb-8 max-w-[62ch] text-lg text-suave">
          Depositás 100 USDC y recibís 100 shares a 1,00. Después de <code>accrue(5)</code>, cada share vale 1,05 y tu
          posición, 105. Acá ese 5 % es lo que rinde en un año: mové los meses, sin firmar nada.
        </p>
        <Simulador serie={serie} mes={mes} alMes={elegirMes} porcentaje={ritmo} alPorcentaje={setRitmo} />
      </section>

      <BandaBlend />

      <div className="franja grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0">
          {desplegado && (
            <div className="mb-14">
              <h2>El precio real, en Testnet</h2>
              <p className="mt-2 mb-5 text-suave">Arranca en 1 y solo sube cuando el vault rinde. Cada escalón es un accrue.</p>
              <div className="h-[300px]">
                <LimiteDeError texto="No se pudo cargar el gráfico.">
                  <Suspense fallback={null}>{puntos && <GraficoPrecio puntos={puntos} />}</Suspense>
                </LimiteDeError>
              </div>
            </div>
          )}
          <h2>Movimientos del vault</h2>
          {desplegado && !movs && <p className="espera mt-4">Leyendo los movimientos…</p>}
          {movs?.length === 0 && movsFallo && <p className="vacio mt-4">No se pudieron leer los movimientos. Recargá la página para probar de nuevo.</p>}
          {movs?.length === 0 && !movsFallo && (
            <p className="vacio mt-4">
              Todavía no hay movimientos. La historia del contrato está en{" "}
              <a href={`${EXPLORADOR}/contract/${VAULT_ID}`} target="_blank" rel="noreferrer">
                Stellar Expert
              </a>
              .
            </p>
          )}
          {movs && movs.length > 0 && (
            <ul className="mt-5 grid gap-0">
              {(todos ? movs : movs.slice(0, 5)).map((m) => (
                <li key={m.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 border-b border-linea py-3.5">
                  <span
                    className={`grid size-10 place-items-center rounded-full ${m.tipo === "vault_accrue" ? "bg-luz" : "bg-petroleo-claro text-petroleo"}`}
                    aria-hidden
                  >
                    {m.tipo === "vault_accrue" ? <TrendingUp size={19} /> : m.tipo === "invirtio" ? <ArrowDownToLine size={19} /> : <ArrowUpFromLine size={19} />}
                  </span>
                  <span>
                    <strong className="block font-semibold">
                      {m.tipo === "vault_accrue"
                        ? `Rindió ${m.porcentaje} % y la share pasó a ${usdc(m.precio!, 4)}`
                        : m.cuenta === PUENTE_ID
                          ? m.tipo === "invirtio" ? "Las garantías invirtieron" : "Las garantías retiraron"
                          : `${m.cuenta === yo ? "Vos" : corta(m.cuenta!)} ${m.tipo === "invirtio" ? (m.cuenta === yo ? "invertiste" : "invirtió") : m.cuenta === yo ? "retiraste" : "retiró"}`}
                    </strong>
                    <a href={m.enlace} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[0.92rem] text-suave hover:underline">
                      {fecha(m.ts)} <ExternalLink size={13} aria-hidden /> <span className="solo-lector">Ver en Stellar Expert</span>
                    </a>
                  </span>
                  <span className={`text-lg font-semibold tabular-nums ${m.tipo === "retiro" ? "sale" : "entra"}`}>
                    {m.tipo === "retiro" ? "−" : "+"}
                    {usdc(centavos(m.monto))}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {movs && movs.length > 5 && !todos && (
            <button type="button" className="secundario mt-5" onClick={() => setTodos(true)}>
              Ver los {movs.length} movimientos
            </button>
          )}
        </section>

        <aside className="grid content-start gap-10">
          {reparto && reparto.garantias + reparto.personas > 0n && (
            <div>
              <h3>Dos contratos, un mismo vault</h3>
              <div className="mt-4 flex h-4 gap-0.5" aria-hidden>
                <span className="bg-petroleo" style={{ width: `${(Number(reparto.garantias) / Number(reparto.garantias + reparto.personas)) * 100}%` }} />
                <span className="flex-1 bg-[#7fb0b8]" />
              </div>
              <dl className="mt-4 gap-y-2! text-base!">
                <dt className="flex items-center gap-2"><i className="size-3 bg-petroleo" aria-hidden /> Garantías de alquiler</dt>
                <dd className="font-semibold">{usdc(centavos(reparto.garantias))} USDC</dd>
                <dt className="flex items-center gap-2"><i className="size-3 bg-[#7fb0b8]" aria-hidden /> Personas que invierten</dt>
                <dd className="font-semibold">{usdc(centavos(reparto.personas))} USDC</dd>
              </dl>
              <p className="mt-3 text-suave">
                El depósito de un alquiler se invierte solo mientras dura el contrato, y lo que rinde es del inquilino. Incluye 2 USDC fijos del puente.{" "}
                <a href="#/como">Ver las garantías</a>
              </p>
            </div>
          )}
          <div>
            <h3>Qué es real y qué no</h3>
            <p className="mt-2 text-suave">
              Los contratos, las transacciones y el interés son reales en Testnet. El ritmo lo decide el admin: no hay un
              mercado detrás, y el APY cuenta cada accrue como un año.
            </p>
          </div>
          {desplegado && (
            <div>
              <h3>Los contratos</h3>
              <ul className="mt-2 grid gap-1">
                {([["Vault", VAULT_ID], ["Inversor", INVERSOR_ID], ["Puente de las garantías", PUENTE_ID]] as const).map(([nombre, id]) => (
                  <li key={id}>
                    <a href={`${EXPLORADOR}/contract/${id}`} target="_blank" rel="noreferrer">
                      {nombre} {corta(id)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <section className="border-t border-linea">
        <div className="franja">
          <h2>Qué puede salir mal</h2>
          <dl className="mt-8 grid! gap-x-14! gap-y-8! text-base! grid-cols-1 md:grid-cols-2">
            {RIESGOS.map(([que, respuesta]) => (
              <div key={que}>
                <dt className="text-xl font-semibold tracking-[-0.02em] text-tinta!">{que}</dt>
                <dd className="mt-2 max-w-[52ch] text-left! whitespace-normal text-suave">{respuesta}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-9">
            <a href="https://github.com/jfacundoayala/depovuelve/blob/main/docs/teoria.md" target="_blank" rel="noreferrer">
              La teoría detrás del vault, con las cuentas
            </a>
          </p>
        </div>
      </section>
    </>
  );
}
