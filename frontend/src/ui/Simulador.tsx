import { simular, type MesSimulado } from "../dominio/simulador";
import { centavos } from "../dominio/vault";
import { usdc } from "../stellar";

const MESES = 12;
const MONTO = 100n * 10_000_000n;

/** Los 12 meses de 100 USDC a ese ritmo. */
export const serieDe = (porcentaje: number) => simular(MONTO, porcentaje, MESES);

type Props = { serie: MesSimulado[]; mes: number; alMes: (n: number) => void; porcentaje: number; alPorcentaje: (n: number) => void };

/** El ejemplo de la consigna, para mover con la mano. Cuenta en el navegador: no firma ni lee nada. */
export function Simulador({ serie, mes, alMes, porcentaje, alPorcentaje }: Props) {
  const hoy = serie[mes];
  const techo = Number(serie[MESES].valor);
  const alto = (n: bigint) => `${(Number(n) / techo) * 100}%`;

  return (
    <div className="ficha grid gap-x-14 gap-y-8 p-6 md:p-9 lg:grid-cols-[21rem_minmax(0,1fr)]">
      <div className="grid content-start gap-6">
        <label>
          <span className="flex justify-between gap-3">
            Meses que pasaron <output>{mes}</output>
          </span>
          <input type="range" min={0} max={MESES} value={mes} onChange={(e) => alMes(Number(e.target.value))} />
        </label>
        <label>
          <span className="flex justify-between gap-3">
            Lo que rinde cada mes <output>{porcentaje} %</output>
          </span>
          <input type="range" min={1} max={10} value={porcentaje} onChange={(e) => alPorcentaje(Number(e.target.value))} />
        </label>
        <dl className="border-t border-linea pt-5 text-base!">
          <dt>Tus shares (no cambian)</dt>
          <dd>{usdc(hoy.shares)}</dd>
          <dt>Precio por share</dt>
          <dd>× {usdc(hoy.precio, 4)}</dd>
          <dt className="mt-2 border-t border-linea pt-3 font-semibold text-tinta!">Tu posición</dt>
          <dd className="mt-2 border-t border-linea pt-3 font-semibold">{usdc(centavos(hoy.valor))} USDC</dd>
        </dl>
      </div>

      <figure className="min-w-0">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <span className="text-[2.6rem] leading-none font-light tracking-[-0.045em] tabular-nums">{usdc(centavos(hoy.valor))}</span>
          <span className="flex gap-5 text-[0.95rem] text-suave">
            <span className="inline-flex items-center gap-2"><i className="size-3 bg-petroleo" aria-hidden /> Pusiste {usdc(MONTO)}</span>
            <span className="inline-flex items-center gap-2"><i className="size-3 bg-luz" aria-hidden /> Ganaste {usdc(centavos(hoy.ganancia))}</span>
          </span>
        </figcaption>
        <div className="mt-6 grid h-56 grid-cols-13 items-end gap-1 border-b border-linea sm:gap-2" aria-hidden>
          {serie.map((m) => (
            <div
              key={m.mes}
              onPointerDown={() => alMes(m.mes)}
              className={`flex h-full cursor-pointer flex-col justify-end transition-opacity ${m.mes > mes ? "opacity-25" : ""}`}
            >
              <div className="bg-luz transition-[height] duration-300" style={{ height: alto(m.ganancia) }} />
              <div className="bg-petroleo transition-[height] duration-300" style={{ height: alto(MONTO) }} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[0.9rem] text-suave" aria-hidden>
          <span>Depositás</span>
          <span>12 meses</span>
        </div>
      </figure>
    </div>
  );
}
