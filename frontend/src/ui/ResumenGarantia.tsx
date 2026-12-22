// El resumen de la garantía que se está armando. La casa se apoya en el panel:
// el suelo del dibujo y el fondo son del mismo color.
import { plazoEnPalabras, usdcExacto } from "../stellar";
import { enColones, notaCambio, type TipoDeCambio } from "../dominio/cambio";
import { Casita } from "./Casita";

/** Los plazos en segundos, tal como se leen del formulario. NaN si no se entienden. */
export type PlazosLeidos = { fin: number; reclamo: number; respuesta: number; mediacion: number; arbitraje: number };

type Props = {
  monto: bigint | null;
  tc?: TipoDeCambio;
  /** undefined mientras no se leyó el contrato. */
  rinde?: boolean;
  plazos: PlazosLeidos;
};

/** Lo mínimo que tiene el árbitro desde que le llega el caso, si su plazo no es más corto. Igual que en el contrato. */
const VENTANA_ARBITRO = 7 * 86_400;

const sirve = (s: number) => Number.isFinite(s) && s > 0;
const enPalabras = (s: number) => (sirve(s) ? plazoEnPalabras(s) : "sin definir");

function Paso({ que, cuanto, condicional }: { que: string; cuanto: number; condicional?: boolean }) {
  return (
    <li className={condicional ? "resumen-paso condicional" : "resumen-paso"}>
      <span>{que}</span>
      <span className={sirve(cuanto) ? "cuanto" : "cuanto sin-definir"}>{enPalabras(cuanto)}</span>
    </li>
  );
}

export function ResumenGarantia({ monto, tc, rinde, plazos }: Props) {
  const total = Object.values(plazos).reduce((a, b) => a + b, 0);
  const completo = Object.values(plazos).every(sirve);
  const hayMonto = monto !== null && monto > 0n;
  return (
    <aside className="resumen" aria-label="Resumen de la garantía">
      <Casita id={0} estado="Creada" />
      <h2 className="m-0! pt-5 text-base! font-medium! tracking-normal! text-[#d5e2e4]">Depósito de garantía</h2>
      <p className="cifra-grande mt-1.5 flex flex-wrap items-baseline gap-x-2 text-[2.9rem] [overflow-wrap:anywhere]">
        {hayMonto ? usdcExacto(monto) : "0,00"} <span className="text-xl font-normal tracking-normal">USDC</span>
      </p>
      {/* El renglón se reserva para que el panel no salte cuando llega el tipo de cambio. */}
      <p className="mt-1.5 min-h-[1.5em] text-[0.9rem] text-niebla">
        {tc && hayMonto && `${enColones(monto, tc)}, ${notaCambio(tc)}`}
      </p>
      {rinde !== undefined && (
        <p className="mt-3 text-[0.95rem]">
          <strong className={rinde ? "font-semibold text-luz" : "font-semibold"}>
            {rinde ? "Rinde en el vault" : "Queda quieto en el contrato"}
          </strong>
          <span className="block text-[#d5e2e4]">
            {rinde ? "Lo que gane o pierda es del inquilino." : "Al final está el mismo monto que entró."}
          </span>
        </p>
      )}

      <h3 className="mt-5 border-t border-white/15 pt-4 text-base!">Los plazos, en orden</h3>
      <ol className="linea-de-tiempo">
        <Paso que="Fin del alquiler" cuanto={plazos.fin} />
        <Paso que="Reclamo" cuanto={plazos.reclamo} />
        <Paso que="Respuesta" cuanto={plazos.respuesta} condicional />
        <Paso que="Conciliación" cuanto={plazos.mediacion} condicional />
        <Paso que="Arbitraje" cuanto={plazos.arbitraje} condicional />
      </ol>
      <p className="mt-3 text-[0.86rem] text-niebla">
        Los de punto hueco corren solo si hay reclamo.
        {sirve(plazos.arbitraje) && ` Si el caso le llega tarde al árbitro, igual tiene ${plazoEnPalabras(Math.min(plazos.arbitraje, VENTANA_ARBITRO))} para decidir.`}
      </p>
      <p className="mt-4 flex items-baseline justify-between gap-4 border-t border-white/15 pt-3.5 font-semibold">
        <span>Total, como máximo</span>
        <span className="text-right text-luz">{completo ? enPalabras(total) : "sin definir"}</span>
      </p>
    </aside>
  );
}
