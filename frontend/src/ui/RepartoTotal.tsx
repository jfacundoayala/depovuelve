import { centavos } from "../dominio/vault";
import { usdc, type Totales } from "../stellar";

const pct = (n: number) => `${n.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

/**
 * A dónde fue cada USDC que entró. El contrato mantiene siempre esta igualdad:
 * depositado + rendimiento = al inquilino + al propietario + en guarda (el
 * rendimiento es negativo si el vault perdió). Si no se cumple, no hay barra.
 */
export function RepartoTotal({ t }: { t: Totales }) {
  const total = t.depositado + t.rendimiento;
  const cierra = total > 0n && t.al_inquilino + t.al_propietario + t.en_guarda === total;
  const rinde = centavos(t.rendimiento);
  const partes = [
    {
      corto: "Inquilinos",
      que: "Volvió a los inquilinos",
      cuanto: t.al_inquilino,
      nota: rinde > 0n ? `Incluye los ${usdc(rinde)} que rindió.` : "Lo que no se descontó del depósito.",
      color: "bg-petroleo text-white",
    },
    { corto: "Propietarios", que: "Cobraron los propietarios", cuanto: t.al_propietario, nota: "Por lo que reclamaron y les correspondió.", color: "bg-[#7fb0b8] text-tinta" },
    { corto: "Guardado", que: "Sigue guardado", cuanto: t.en_guarda, nota: "Lo depositado en las garantías abiertas.", color: "bg-luz text-tinta" },
  ].map((p) => ({ ...p, parte: cierra ? (Number(p.cuanto) / Number(total)) * 100 : 0 }));

  return (
    <>
      <p className="mt-3 max-w-[62ch] text-lg text-suave">
        Los inquilinos depositaron <strong className="font-semibold text-tinta tabular-nums">{usdc(t.depositado)}</strong>
        {rinde > 0n && (
          <>
            {" "}y el vault sumó <strong className="font-semibold text-tinta tabular-nums">{usdc(rinde)}</strong> de rendimiento
          </>
        )}
        {rinde < 0n && (
          <>
            {" "}y el vault perdió <strong className="font-semibold text-tinta tabular-nums">{usdc(-rinde)}</strong>
          </>
        )}
        .{cierra && <> Así se repartieron esos <strong className="font-semibold text-tinta tabular-nums">{usdc(centavos(total))}</strong> USDC.</>}
      </p>
      {/* La lista de abajo dice lo mismo en texto. */}
      {cierra && (
        <div className="mt-7 flex h-16 gap-1 overflow-hidden rounded-[12px] font-semibold md:h-20" aria-hidden>
          {partes.filter((p) => p.cuanto > 0n).map((p) => (
            <span key={p.que} className={`@container flex min-w-1 items-center overflow-hidden whitespace-nowrap ${p.color}`} style={{ flex: `${p.parte} 0 0` }}>
              <span className="hidden px-3.5 @[7.4rem]:inline">{p.corto}</span>
            </span>
          ))}
        </div>
      )}
      <dl className="mt-7 grid! grid-cols-1 gap-x-10! gap-y-6! text-base! md:grid-cols-3">
        {partes.map((p) => (
          <div key={p.que} className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 md:block">
            <dt className="contents text-tinta! md:flex md:items-center md:gap-2.5">
              <i className={`size-3.5 self-center rounded-[3px] ${p.color}`} aria-hidden />
              <span className="font-semibold">{p.que}</span>
            </dt>
            <dd className="text-right! text-2xl font-semibold tracking-[-0.03em] md:mt-1 md:text-left! md:text-[2.6rem] md:leading-tight">{usdc(centavos(p.cuanto))}</dd>
            <dd className="col-start-2 col-end-4 text-left! whitespace-normal text-suave">
              {cierra && `${pct(p.parte)} del total. `}
              {p.nota}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
