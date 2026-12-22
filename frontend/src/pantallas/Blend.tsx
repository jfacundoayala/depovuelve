import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BLEND, blend, reparto100, sharesA, sharesParaCobrar, valorA, type EstadoBlend, type Pool } from "../dominio/blend";
import { centavos, type Posicion } from "../dominio/vault";
import { Ciudad } from "../ui/Ciudad";
import { ConTasa, PrecioVivo, tasaAhora, usePool } from "../ui/PrecioVivo";
import { Filas } from "../ui/Filas";
import { MensajeError } from "../ui/MensajeError";
import { ListaPestanas, Panel, Pestana, Pestanas } from "../ui/pestanas";
import { EXPLORADOR, aUnidad, alcanzanXlm, corta, cuenta, enPrueba, mensajeDeError, porciento, usdc } from "../stellar";

type Props = { yo?: string; version: number; alCambiar: () => void; alProbar?: () => void };
/** `de`: la cuenta de la que son esos números. */
type Mio = { de: string; posicion: Posicion; saldo: bigint };

/** Lo que se compra de una vez para probar: el USDC de Blend es escaso en el DEX. */
const COMPRA = "10";
const CADA_MS = 15_000;

const enXlm = (n: number) => Math.round(n).toLocaleString("es-AR");
const n2 = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const DIFERENCIAS = [
  ["Quién paga el interés", "El admin", "Los que piden prestado en Blend"],
  ["Cuándo sube la share", "Cuando el admin corre accrue", "Todo el tiempo, sola"],
  ["Quién decide cuánto", "El admin", "Cuánta plata del pool está prestada"],
  ["Puede bajar", "No", "Sí, si Blend sufre una pérdida"],
  ["Retirar", "Siempre", "Mientras el pool tenga plata libre"],
];

const RIESGOS = [
  ["Todo el pool está prestado", "Hay que esperar a que alguien devuelva. Cuanto menos queda libre, más caro es pedir, y eso empuja a devolver."],
  ["Alguien no devuelve su préstamo", "Primero responde su garantía y después el seguro de Blend. Si no alcanza, la pérdida se reparte entre los que depositaron y la share baja."],
  ["Alguien quiere inflar el precio", "El precio sale de la tasa de Blend, no del saldo de este contrato. Mandarle tokens no lo mueve."],
  ["Alguien quiere tomar el control", "El vault no tiene admin. Nadie puede pausarlo, cambiarlo ni mover tus shares. El pool de Blend sí tiene reglas propias."],
];

/** Lo que vale una posición a esa tasa y lo que ganó. Sin tasa, lo último que dijo el contrato. */
function cuentas(p: Posicion, tasa: number | undefined) {
  const valor = tasa ? valorA(p.shares, tasa) : p.valor;
  // El contrato redondea la última cifra a su favor: recién invertido no se lee como una pérdida.
  return { valor, ganancia: valor > p.invertido ? valor - p.invertido : 0n };
}

/** De 100 USDC en el pool a lo que cobra quien deposita, con los números de este momento. */
function Reparto({ pool }: { pool: Pool }) {
  const r = reparto100(pool);
  const pasos: [string, string, string][] = [
    [n2(r.prestados), "están prestados", `Los otros ${n2(100 - r.prestados)} quedan libres, para los que quieran retirar.`],
    [n2(r.interes), "pagan de interés por año", `Es un ${porciento(pool.pagan)} sobre lo prestado.`],
    [n2(r.alSeguro), "van al seguro del pool", "Cubre a los que no devuelven."],
    [n2(r.tuyo), "son de los que depositaron", "Se suman solos al precio de la share."],
  ];
  return (
    <>
      <div className="mt-8 flex h-12 overflow-hidden rounded-[10px] font-semibold" aria-hidden>
        <span className="flex items-center bg-petroleo px-4 text-white" style={{ width: `${r.prestados}%` }}>
          Prestado
        </span>
        <span className="flex flex-1 items-center bg-petroleo-claro px-4 text-petroleo">Libre</span>
      </div>
      <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {pasos.map(([cuanto, que, nota], i) => (
          <li key={que}>
            <strong className={`block text-[2.6rem] leading-none font-semibold tracking-[-0.04em] tabular-nums ${i === 3 ? "text-petroleo" : ""}`}>{cuanto}</strong>
            <span className="mt-3 block text-lg font-semibold">{que}</span>
            <span className="mt-1 block text-suave">{nota}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** El vault con rendimiento real: presta los USDC en Blend y la share sube sola. */
export function Blend({ yo, version, alCambiar, alProbar }: Props) {
  const pool = usePool(version);
  const [leido, setLeido] = useState<Mio>();
  // Al cambiar de cuenta, lo de la anterior no se muestra ni se usa.
  const mio = leido?.de === yo ? leido : undefined;
  const [estado, setEstado] = useState<EstadoBlend>();
  /** Lo que cuesta la compra y los XLM que la cuenta puede gastar. Cada dato puede faltar. */
  const [compra, setCompra] = useState<{ cuesta?: number; libres?: number }>({});
  const [monto, setMonto] = useState(COMPRA);
  const [aCobrar, setACobrar] = useState("");
  const [ocupado, setOcupado] = useState<"comprar" | "invertir" | "retirar">();
  const [error, setError] = useState<string>();
  /** Aparte de `error`: se borra sola cuando la lectura se recupera. */
  const [errorLectura, setErrorLectura] = useState<string>();
  const [hecho, setHecho] = useState<{ texto: string; hash: string }>();

  const cargar = useCallback(async () => {
    const [estado, posicion, saldo] = await Promise.all([blend.estado(), yo ? blend.posicion(yo) : undefined, yo ? blend.saldo(yo) : 0n]);
    return { estado, mio: yo && posicion ? { de: yo, posicion, saldo } : undefined };
  }, [yo]);

  useEffect(() => {
    setError(undefined);
    setErrorLectura(undefined);
    setHecho(undefined);
  }, [yo]);

  useEffect(() => {
    let vivo = true;
    const pedir = (avisar: boolean) =>
      cargar()
        .then((d) => {
          if (!vivo) return;
          setEstado(d.estado);
          setLeido(d.mio);
          setErrorLectura(undefined);
        })
        .catch((e) => vivo && avisar && setErrorLectura(mensajeDeError(e)));
    void pedir(true);
    const reloj = setInterval(() => void pedir(false), CADA_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [cargar, version]);

  const sinSaldo = mio?.saldo === 0n;
  useEffect(() => {
    setCompra({});
    if (!sinSaldo || !yo) return;
    let vivo = true;
    const sumar = (x: { cuesta?: number; libres?: number }) => vivo && setCompra((antes) => ({ ...antes, ...x }));
    blend.cotizar(COMPRA).then((cuesta) => sumar({ cuesta })).catch(() => undefined);
    // Una cuenta que todavía no existe recibe XLM de Friendbot al comprar.
    cuenta(yo).then((c) => sumar({ libres: c.existe ? c.xlmLibre : undefined })).catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [sinSaldo, yo, version]);
  const { cuesta, libres } = compra;
  const faltanXlm = cuesta !== undefined && libres !== undefined && !alcanzanXlm(libres, cuesta);

  async function hacer(que: NonNullable<typeof ocupado>, f: () => Promise<{ hash: string }>, texto: string) {
    setOcupado(que);
    setError(undefined);
    setHecho(undefined);
    try {
      const { hash } = await f();
      setHecho({ texto, hash });
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(undefined);
    }
  }

  const p = mio?.posicion;
  const invirtio = !!p && p.shares > 0n;
  const aInvertir = aUnidad(monto);

  function invertir(e: FormEvent) {
    e.preventDefault();
    if (!yo || !mio || !aInvertir) return setError("Escribí un monto mayor que cero, por ejemplo 10.");
    if (aInvertir > mio.saldo) return setError("No te alcanza el saldo de USDC de Blend.");
    void hacer("invertir", () => blend.invertir(yo, aInvertir), `Prestaste ${usdc(aInvertir)} USDC en Blend.`);
  }

  function retirarParte(e: FormEvent) {
    e.preventDefault();
    if (!yo || !p || !pool) return;
    const cuanto = aUnidad(aCobrar);
    const shares = sharesParaCobrar(cuanto, p.shares, tasaAhora(pool));
    if (typeof shares === "string") return setError(shares);
    void hacer("retirar", () => blend.retirar(yo, shares), `Retiraste ${usdc(cuanto!)} USDC de Blend.`).then(() => setACobrar(""));
  }

  const cifras: [string, string][] = [
    ["Rinde por año, hoy", pool ? porciento(pool.reciben) : "…"],
    ["Pagan los que piden prestado", pool ? porciento(pool.pagan) : "…"],
    ["Depositado en el pool", pool ? `${usdc(pool.depositado, 0)} USDC` : "…"],
    ["Puesto por este vault", estado ? `${usdc(centavos(estado.activos))} USDC` : "…"],
  ];

  const comprar = (
    <>
      <p className="mt-4">Blend usa en Testnet su propio USDC de prueba, distinto del de Circle. Se consigue con XLM de prueba.</p>
      <button
        type="button"
        className="mt-4 w-full"
        disabled={!!ocupado || faltanXlm}
        onClick={() => yo && void hacer("comprar", () => blend.comprar(yo, COMPRA), `Ya tenés ${COMPRA} USDC de Blend.`)}
      >
        {ocupado === "comprar" ? "Cambiando…" : `Cambiar XLM por ${COMPRA} USDC`}
      </button>
      {cuesta !== undefined && (
        <p className="mt-3 text-[0.95rem] text-suave">
          Hoy cuesta unos {enXlm(cuesta)} XLM.
          {faltanXlm &&
            ` No te alcanzan: tenés ${enXlm(libres)} libres. ${enPrueba() ? "Para seguir probando, elegí «Empezar de cero» en el menú «Prueba»." : "Sumá XLM de prueba o usá otra cuenta."}`}
        </p>
      )}
    </>
  );

  return (
    <>
      <section className="escena-noche">
        <div className="cielo sin-sol">
          <Ciudad meses={9} />
          <div className="relative mx-auto grid max-w-[74rem] items-center gap-x-12 px-6 pt-12 pb-16 lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:pt-16 lg:pb-56">
            <div className="min-w-0 pb-10 lg:pb-0">
              {invirtio ? (
                <>
                  <h1 className="text-xl! font-normal! tracking-normal! text-[#d5e2e4]">Tu plata, prestada en Blend</h1>
                  <p className="cifra-grande mt-3 -ml-1 text-[clamp(3rem,9vw,6.6rem)]">
                    <ConTasa pool={pool}>{(tasa) => usdc(cuentas(p, tasa).valor, 7)}</ConTasa>
                  </p>
                  <p className="mt-5 max-w-[38ch] text-xl text-[#d5e2e4]">
                    Pusiste {usdc(p.invertido)} USDC y ganaste <strong className="font-semibold text-luz tabular-nums"><ConTasa pool={pool}>{(tasa) => usdc(cuentas(p, tasa).ganancia, 7)}</ConTasa></strong>. Sube solo, sin que nadie toque nada.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="cifra-grande text-[clamp(2.7rem,5.4vw,4.6rem)]! leading-[1]! tracking-[-0.05em]!">El interés lo paga quien pide prestado</h1>
                  <p className="mt-6 max-w-[46ch] text-xl text-[#d5e2e4]">
                    Este vault presta tus USDC en Blend, un mercado de préstamos de Stellar. Nadie suma el interés a mano: mirá subir la share.
                  </p>
                  <p className="mt-9">
                    <span className="block text-[#d5e2e4]">Una share vale ahora</span>
                    <PrecioVivo pool={pool} className="cifra-grande mt-2 -ml-0.5 block text-[clamp(2.7rem,7.4vw,5.4rem)] text-luz" />
                  </p>
                </>
              )}
            </div>

            <div className="rounded-[18px] bg-white p-6 text-tinta">
              {!yo ? (
                <>
                  <h2 className="text-2xl!">Probalo con {COMPRA} USDC</h2>
                  <p className="mt-2 text-suave">Te armamos una cuenta de prueba. No instalás nada.</p>
                  <button className="mt-5 w-full" disabled={!alProbar} onClick={alProbar}>
                    Probar sin billetera
                  </button>
                </>
              ) : !mio ? (
                <p className="min-h-[18rem]">{errorLectura ?? "Leyendo tu posición…"}</p>
              ) : (
                <Pestanas defaultValue="invertir">
                  <ListaPestanas aria-label="Qué querés hacer">
                    <Pestana value="invertir">Invertir</Pestana>
                    <Pestana value="retirar">Retirar</Pestana>
                  </ListaPestanas>
                  <Panel value="invertir">
                    {sinSaldo ? (
                      comprar
                    ) : (
                      <form onSubmit={invertir}>
                        <label>
                          Monto en USDC de Blend
                          <input className="text-2xl! font-semibold tabular-nums" value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" />
                        </label>
                        <p className="mt-2 text-[0.95rem] text-suave">Disponible {usdc(mio.saldo)}</p>
                        <Filas
                          filas={[
                            ["Recibís, aprox.", aInvertir && pool ? `${usdc(sharesA(aInvertir, pool.tasa), 4)} shares` : "…"],
                            ["En un año, al ritmo de hoy", aInvertir && pool ? `+${n2((Number(aInvertir) / 1e7) * pool.reciben)} USDC` : "…"],
                          ]}
                        />
                        <button className="mt-4 w-full" disabled={!!ocupado}>
                          {ocupado === "invertir" ? "Invirtiendo…" : "Invertir en Blend"}
                        </button>
                      </form>
                    )}
                  </Panel>
                  <Panel value="retirar">
                    {invirtio ? (
                      <>
                        <ConTasa pool={pool}>
                          {(tasa) => {
                            const { valor, ganancia } = cuentas(p, tasa);
                            return <Filas filas={[["Tenés", `${usdc(p.shares, 4)} shares`], ["Valen", `${usdc(valor, 7)} USDC`], ["De ganancia", `${usdc(ganancia, 7)} USDC`]]} />;
                          }}
                        </ConTasa>
                        <form onSubmit={retirarParte}>
                          <label>
                            Sacar una parte, en USDC
                            <input className="font-semibold tabular-nums" value={aCobrar} onChange={(e) => setACobrar(e.target.value)} inputMode="decimal" placeholder="Por ejemplo, 3" />
                          </label>
                          <button className="mt-3 w-full" disabled={!!ocupado || !aCobrar || !pool}>
                            Retirar esa parte
                          </button>
                        </form>
                        <button
                          type="button"
                          className="secundario mt-3 w-full"
                          disabled={!!ocupado}
                          onClick={() => yo && void hacer("retirar", () => blend.retirar(yo, p.shares), "Retiraste todo de Blend.")}
                        >
                          {ocupado === "retirar" ? "Retirando…" : "Retirar todo"}
                        </button>
                      </>
                    ) : (
                      <p className="text-suave">Todavía no invertiste, así que no hay nada para retirar.</p>
                    )}
                  </Panel>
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
                {(mio || !yo) && <MensajeError texto={error ?? errorLectura} clase="error mt-4" />}
              </div>
            </div>
          </div>
        </div>
        <div className="relative bg-noche">
          <dl className="mx-auto grid! max-w-[74rem] grid-cols-2 gap-x-6! gap-y-5! px-6 py-7 md:grid-cols-4">
            {cifras.map(([que, cuanto]) => (
              <div key={que}>
                <dt className="text-base text-niebla!">{que}</dt>
                <dd className="text-left! text-2xl whitespace-nowrap">{cuanto}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="franja">
        <h2>De cada 100 USDC que hay en el pool</h2>
        <p className="mt-3 max-w-[62ch] text-lg text-suave">Son los números de este momento, leídos del contrato de Blend. Cambian con cada préstamo.</p>
        {pool ? <Reparto pool={pool} /> : <p className="espera mt-8">{pool === null ? "Blend no respondió. Recargá la página para probar de nuevo." : "Leyendo el pool…"}</p>}
      </section>

      <section className="border-t border-linea bg-white">
        <div className="franja grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0">
            <h2>Los dos vaults, uno al lado del otro</h2>
            <p className="mt-3 max-w-[60ch] text-lg text-suave">El contrato inversor es el mismo, sin cambiarle una línea. Solo apunta a otro vault.</p>
            <div className="mt-7">
              <table className="w-full border-collapse text-left max-sm:text-[0.92rem]">
                <thead>
                  <tr className="border-b-2 border-tinta">
                    <td />
                    <th className="py-3 pr-3 sm:pr-5 font-semibold">
                      <a href="#/rendimiento">El de la tarea</a>
                    </th>
                    <th className="py-3 font-semibold">Con Blend</th>
                  </tr>
                </thead>
                <tbody>
                  {DIFERENCIAS.map(([que, uno, otro]) => (
                    <tr key={que} className="border-b border-linea align-top">
                      <th className="py-3.5 pr-3 sm:pr-5 font-normal text-suave">{que}</th>
                      <td className="py-3.5 pr-3 sm:pr-5">{uno}</td>
                      <td className="py-3.5 font-semibold">{otro}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <aside>
            <h3>Los contratos</h3>
            <ul className="mt-2 grid gap-1">
              {([["Vault", BLEND.vault], ["Inversor", BLEND.inversor], ["Pool de Blend", BLEND.pool]] as const).map(([nombre, id]) => (
                <li key={id}>
                  <a href={`${EXPLORADOR}/contract/${id}`} target="_blank" rel="noreferrer">
                    {nombre} {corta(id)}
                  </a>
                </li>
              ))}
            </ul>
            <h3 className="mt-9">Qué es real y qué no</h3>
            <p className="mt-2 text-suave">
              Los contratos, los préstamos y el interés corren en Testnet, con tokens sin valor. Entre una lectura y otra, la web sigue
              la misma cuenta que hace Blend. El interés de hoy no asegura el de mañana.
            </p>
          </aside>
        </div>
      </section>

      <section className="border-t border-linea">
        <div className="franja">
          <h2>Qué puede salir mal</h2>
          <dl className="mt-8 grid! grid-cols-1 gap-x-14! gap-y-8! text-base! md:grid-cols-2">
            {RIESGOS.map(([que, respuesta]) => (
              <div key={que}>
                <dt className="text-xl font-semibold tracking-[-0.02em] text-tinta!">{que}</dt>
                <dd className="mt-2 max-w-[52ch] text-left! whitespace-normal text-suave">{respuesta}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
