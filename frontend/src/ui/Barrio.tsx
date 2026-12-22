import type { Garantia } from "../stellar";

const TECHOS = ["M60 78 L130 30 L200 78Z", "M54 78 V46 H206 V78Z", "M54 78 L54 34 L206 60 V78Z"];

/**
 * Las últimas garantías, una casa por cada una sobre la calle: con luz si la
 * plata sigue guardada. Es la misma casa que lleva su tarjeta. Las que no entran
 * en el ancho bajan de renglón y quedan tapadas.
 */
export function Barrio({ garantias }: { garantias?: Pick<Garantia, "id" | "estado">[] }) {
  return (
    <div className="barrio" aria-hidden>
      <ul className="mx-auto flex h-[7.9rem] max-w-[74rem] flex-wrap justify-between gap-x-2 overflow-hidden px-6 after:flex-auto after:content-[''] md:h-[10.4rem] md:gap-x-12">
        {garantias?.slice(0, 12).map((g) => {
          const luz = g.estado !== "Cerrada" && g.estado !== "Cancelada";
          return (
            <li key={g.id} className="w-[6.4rem] md:w-[10.8rem]">
              <svg className={`block h-[5.9rem] w-full md:h-[8.4rem] ${luz ? "con-luz" : "sin-luz"}`} viewBox="50 24 160 114" preserveAspectRatio="xMidYMax meet">
                <path className="k-techo" d={TECHOS[Number(g.id) % TECHOS.length]} />
                <path className="k-pared" d="M66 78h128v60H66z" />
                <path className="k-vidrio" d="M80 92h26v22H80zM154 92h26v22h-26z" />
                <path className="k-marco" d="M93 92v22M167 92v22" />
                <path className="k-puerta" d="M118 96h24v42h-24z" />
                <circle className="k-llave" cx="137" cy="118" r="1.8" />
              </svg>
              <span className={`block text-center text-[0.9rem] leading-8 ${luz ? "font-semibold text-luz" : "text-niebla"}`}>N.º {g.id}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
