import { ArrowDownToLine, ArrowUpFromLine, FileText } from "lucide-react";
import type { ReactNode } from "react";
import { centavos } from "../dominio/vault";
import { EXPLORADOR, corta, usdc, type Movimiento } from "../stellar";

type Dia = { dia: string; movs: Movimiento[]; entro: bigint; salio: bigint };

const diaDe = (ts: number) =>
  new Date(ts * 1000).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const horaDe = (ts: number) => new Date(ts * 1000).toLocaleTimeString("es-AR", { timeStyle: "short" });

function porDia(lista: Movimiento[]): Dia[] {
  const dias: Dia[] = [];
  for (const m of lista) {
    const dia = diaDe(m.ts);
    if (dias.at(-1)?.dia !== dia) dias.push({ dia, movs: [], entro: 0n, salio: 0n });
    const d = dias[dias.length - 1];
    d.movs.push(m);
    if (m.monto && m.monto > 0n) d.entro += m.monto;
    if (m.monto && m.monto < 0n) d.salio -= m.monto;
  }
  return dias;
}

const COLUMNAS = "lg:grid-cols-[2.5rem_minmax(0,1fr)_4rem_8.5rem_6.5rem_7rem_7rem_2.5rem]";

type Props = {
  lista: Movimiento[];
  /** Falta historia: el día más viejo puede estar por la mitad y no lleva suma. */
  cortada: boolean;
  nombre: (m: Movimiento) => { que: string; motivo?: string };
};

/** Los movimientos como un libro de caja: un bloque por día, lo que entra en una columna y lo que sale en otra. */
export function LibroDeMovimientos({ lista, cortada, nombre }: Props) {
  const dias = porDia(lista);
  return (
    <div className="mt-6 grid gap-8">
      {dias.map((d, i) => {
        const suma = !(cortada && i === dias.length - 1);
        return (
          <section key={d.dia}>
            <div className={`grid grid-cols-2 items-end gap-x-4 gap-y-2 pb-3 lg:px-5 ${COLUMNAS}`}>
              <h3 className="col-span-2 first-letter:uppercase lg:col-span-5">{d.dia}</h3>
              <Suma que="Entró" cuanto={suma ? d.entro : undefined} />
              <Suma que="Salió" cuanto={suma ? d.salio : undefined} />
            </div>
            <ul className="overflow-hidden rounded-[16px] border border-linea bg-white">
              {d.movs.map((m) => (
                <Renglon key={m.id} m={m} {...nombre(m)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const Suma = ({ que, cuanto }: { que: string; cuanto?: bigint }) => (
  <p className="flex items-baseline gap-2 leading-tight tabular-nums lg:block lg:text-right">
    <span className="text-[0.92rem] text-suave lg:block">{que}</span>
    {cuanto !== undefined && <strong className="font-semibold">{usdc(centavos(cuanto))}</strong>}
  </p>
);

function Renglon({ m, que, motivo }: { m: Movimiento; que: string; motivo?: string }) {
  const entra = m.monto !== undefined && m.monto > 0n;
  const sale = m.monto !== undefined && m.monto < 0n;
  const icono: ReactNode = entra ? <ArrowDownToLine size={19} /> : sale ? <ArrowUpFromLine size={19} /> : <FileText size={18} />;
  return (
    <li className={`grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-linea px-4 py-3 first:border-t-0 lg:gap-x-4 lg:px-5 lg:py-2.5 ${COLUMNAS}`}>
      <span
        className={`row-span-2 grid size-10 place-items-center self-start rounded-full lg:row-span-1 ${entra ? "bg-petroleo-claro text-petroleo" : sale ? "text-[#a8481a] ring-[1.5px] ring-[#dcae98] ring-inset" : "bg-fondo text-suave"}`}
        aria-hidden
      >
        {icono}
      </span>
      <span className="min-w-0 leading-snug">
        <strong className="font-semibold">{que}</strong>
        {motivo && <span className="block text-[0.92rem] text-suave">{motivo.charAt(0).toUpperCase() + motivo.slice(1)}</span>}
      </span>
      {/* En celular, garantía, cuenta y hora comparten el renglón de abajo; en pantalla grande, cada una es una columna. */}
      <span className="order-3 col-span-2 col-start-2 row-start-2 mt-1 flex flex-wrap gap-x-2.5 pr-9 text-[0.92rem] text-suave lg:contents">
        <span className="whitespace-nowrap">{m.garantia ? `N.º ${m.garantia}` : ""}</span>
        <span>
          {m.cuenta && (
            <a href={`${EXPLORADOR}/account/${m.cuenta}`} target="_blank" rel="noreferrer">
              {corta(m.cuenta)}
            </a>
          )}
        </span>
        <span className="whitespace-nowrap">{horaDe(m.ts)}</span>
      </span>
      <span className={`text-right text-lg whitespace-nowrap tabular-nums lg:row-start-1 ${sale ? "sale lg:col-start-7" : "entra lg:col-start-6"}`}>
        {m.monto !== undefined && (
          <>
            <span className="solo-lector">{entra ? "Entró" : "Salió"} </span>
            {entra ? "+" : "−"}
            {usdc(centavos(entra ? m.monto : -m.monto))}
          </>
        )}
      </span>
      <a className="order-4 col-start-3 row-start-2 self-end text-right text-[0.92rem] underline underline-offset-4 lg:order-none lg:col-start-8 lg:row-start-1 lg:self-center" href={m.enlace} target="_blank" rel="noreferrer">
        Ver<span className="solo-lector"> la transacción</span>
      </a>
    </li>
  );
}
