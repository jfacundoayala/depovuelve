import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowUpFromLine, ExternalLink, TrendingUp } from "lucide-react";
import { Edificio, MESES, encendidos } from "../ui/Edificio";
import { ListaPestanas, Panel, Pestana, Pestanas } from "../ui/pestanas";
import { EXPLORADOR, aUnidad, corta, fecha, lectura, mensajeDeError, usdc } from "../stellar";
import {
  INVERSOR_ID, PUENTE_ID, VAULT_ID, apyEstimado, centavos, gananciaAnual, movimientosVault, preciosPorMes, sharesPor, vault, type EstadoVault, type MovimientoVault, type Posicion,
} from "../dominio/vault";

const GraficoPrecio = lazy(() => import("../ui/grafico"));

type Datos = { estado: EstadoVault; precio: bigint; admin: string; posicion?: Posicion; saldo?: bigint };
type Props = { yo?: string; version: number; alCambiar: () => void; alProbar?: () => void };

/** Cada cuánto se vuelve a leer, para ver subir la posición sin recargar. */
const CADA_MS = 6_000;

const porciento = (n: number) => `${(n * 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;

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

/** Lo que va a pasar, antes de firmar. */
function Vista({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="mt-4 block! text-base!">
      {filas.map(([que, cuanto]) => (
        <div key={que} className="flex justify-between gap-3 border-t border-linea py-2.5">
          <dt>{que}</dt>
          <dd className="font-semibold">{cuanto}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Invertir en el vault y ver cuánto rinde. */
export function Rendimiento({ yo, version, alCambiar, alProbar }: Props) {
  const [datos, setDatos] = useState<Datos>();
  const [movs, setMovs] = useState<MovimientoVault[]>();
  const [movsFallo, setMovsFallo] = useState(false);
  const [todos, setTodos] = useState(false);
  const [monto, setMonto] = useState("100");
  const [porcentaje, setPorcentaje] = useState("5");
  const [ocupado, setOcupado] = useState<"invertir" | "retirar" | "accrue">();
  const [error, setError] = useState<string>();
  const [hecho, setHecho] = useState<{ texto: string; hash: string }>();
  const desplegado = !!VAULT_ID && !!INVERSOR_ID;

  const cargar = useCallback(async (): Promise<Datos> => {
    const [estado, precio, admin, posicion, saldo] = await Promise.all([
      vault.estado(),
      vault.precio(),
      vault.admin(),
      yo ? vault.posicion(yo) : undefined,
      // Una cuenta que no acepta USDC no tiene saldo para leer.
      yo ? lectura.saldoUsdc(yo).catch(() => 0n) : undefined,
    ]);
    return { estado, precio, admin, posicion, saldo };
  }, [yo]);

  useEffect(() => {
    if (!desplegado) return;
    let vivo = true;
    const leer = (avisar: boolean) =>
      cargar()
        .then((d) => vivo && setDatos(d))
        .catch((e) => vivo && avisar && setError(mensajeDeError(e)));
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
  const puntos = useMemo(() => (datos && movs ? preciosPorMes(movs, accrues, datos.precio) : undefined), [datos, movs, accrues]);
  const aInvertir = aUnidad(monto);
  const esAdmin = !!datos && yo === datos.admin;
  const pct = BigInt(Math.max(0, Math.trunc(Number(porcentaje)) || 0));
  const costo = datos ? (datos.estado.activos * pct) / 100n : 0n;
  const precioDespues = datos && datos.estado.shares > 0n ? ((datos.estado.activos + costo) * 10_000_000n) / datos.estado.shares : 10_000_000n;
  const invirtio = !!p && p.shares > 0n;

  return (
    <>
      <section className="escena-noche">
        <div className="mx-auto grid max-w-[74rem] items-end gap-x-8 px-6 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_19rem_21.5rem]">
          <div className="self-center py-10 lg:py-16">
            <h1 className={invirtio ? "text-xl! font-normal! tracking-normal! text-niebla" : "cifra-grande text-[clamp(2.6rem,5vw,3.9rem)]! tracking-[-0.045em]!"}>
              {invirtio ? "Tu plata en el vault" : "Que tu plata no quede a oscuras"}
            </h1>
            {invirtio ? (
              <>
                <p className="cifra-grande mt-2 -ml-1 text-[clamp(4.6rem,9vw,7rem)]">{usdc(centavos(valor ?? p.valor))}</p>
                <p className="mt-3 text-lg text-niebla">
                  Pusiste {usdc(p.invertido)} USDC, tenés {usdc(p.shares)} shares y ganaste <strong className="font-semibold text-luz">{usdc(centavos(p.ganancia))}</strong>.
                </p>
              </>
            ) : (
              <p className="mt-5 max-w-[38ch] text-lg text-niebla">
                Invertís USDC y recibís shares. Cada mes que el vault rinde se enciende un piso, y tus shares valen más.
              </p>
            )}
            {desplegado && (
              <>
                <dl className="mt-9 grid! max-w-[27rem] grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-6! gap-y-5!">
                  {[
                    ["Precio por share", datos ? usdc(precio ?? datos.precio, 4) : "…"],
                    ["APY estimado", !datos ? "…" : apy === undefined ? "Sin datos" : porciento(apy)],
                    ["Total en el vault", datos ? `${usdc(centavos(datos.estado.activos))} USDC` : "…"],
                    ...(invirtio
                      ? [["Ganarías en un año", apy === undefined ? "Sin datos" : `+${usdc(gananciaAnual(p.valor, apy))}`]]
                      : []),
                  ].map(([que, cuanto]) => (
                    <div key={que}>
                      <dt className="text-base text-niebla!">{que}</dt>
                      <dd className="text-left! text-2xl whitespace-nowrap">{cuanto}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5 max-w-[42ch] text-[0.95rem] text-niebla">
                  {datos && apy === undefined
                    ? "El APY aparece cuando el vault rinde por primera vez."
                    : "Si cada accrue fuera un mes y el ritmo siguiera igual. Es una simulación, no una promesa."}
                </p>
              </>
            )}
          </div>

          <figure className="order-last mx-auto w-full max-w-[17rem] md:order-none md:max-w-none md:pt-10">
            <figcaption className="mb-3 text-center text-niebla">
              {accrues === 0 ? "Se enciende un piso por mes" : `${accrues} ${accrues === 1 ? "mes simulado" : "meses simulados"}`}
            </figcaption>
            <Edificio
              noche
              meses={accrues}
              className="w-full"
              titulo={`Edificio de ${MESES} pisos con ${n} ${n === 1 ? "encendido" : "encendidos"}, uno por cada mes que rindió el vault`}
            />
          </figure>

          <div className="mb-10 self-center rounded-[18px] bg-white p-6 text-tinta md:col-span-2 lg:col-span-1 lg:mb-0">
            {!desplegado ? (
              <p>El vault todavía no está desplegado en Testnet.</p>
            ) : !yo ? (
              <>
                <h2 className="text-2xl!">Probalo con 100 USDC</h2>
                <p className="mt-2 text-suave">Te armamos una cuenta de prueba con USDC sin valor. No instalás nada.</p>
                <button className="mt-5 w-full" disabled={!alProbar} onClick={alProbar}>
                  Probar sin billetera
                </button>
              </>
            ) : !datos ? (
              <p className="min-h-[22rem]">{error ?? "Leyendo el vault…"}</p>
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
                    <Vista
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
                      <Vista filas={[["Devolvés", `${usdc(p.shares)} shares`], ["Cobrás", `${usdc(centavos(p.valor))} USDC`], ["De ganancia", `${usdc(centavos(p.ganancia))} USDC`]]} />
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
                      <Vista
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
              {error && (datos || !yo) && <p className="error mt-4">{error}</p>}
            </div>
          </div>
        </div>
      </section>

      <div className="franja grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0">
          {desplegado && (
            <div className="mb-14">
              <h2>Precio por share</h2>
              <p className="mt-2 mb-5 text-suave">Arranca en 1 y solo sube cuando el vault rinde.</p>
              <div className="h-[300px]">
                <Suspense fallback={null}>{puntos && <GraficoPrecio puntos={puntos} />}</Suspense>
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
              {(todos ? movs : movs.slice(0, 8)).map((m) => (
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
          {movs && movs.length > 8 && !todos && (
            <button type="button" className="secundario mt-5" onClick={() => setTodos(true)}>
              Ver los {movs.length} movimientos
            </button>
          )}
        </section>

        <aside className="grid content-start gap-8">
          <div>
            <h3>Qué es real y qué no</h3>
            <p className="mt-2 text-suave">
              Los contratos, las transacciones y el interés son reales en Testnet. El ritmo lo decide el admin: no hay un
              mercado detrás, y el APY repite ese ritmo un año. Los depósitos de las garantías nuevas también se invierten acá, y lo que rinden es del inquilino.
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
    </>
  );
}
