import type { ReactNode } from "react";
import { Ciudad } from "./Ciudad";

type Props = {
  /** Cuántas ventanas de la ciudad van prendidas. */
  meses: number;
  /** Las cifras de la franja de abajo. */
  cifras: (readonly [string, string])[];
  /** Lo que va parado sobre la calle, delante de la ciudad. */
  calle?: ReactNode;
  children: ReactNode;
};

/** La ciudad de noche de la portada, para abrir las páginas de trabajo. Va de borde a borde de la ventana. */
export function CabeceraNoche({ meses, cifras, calle, children }: Props) {
  return (
    <div className="cabecera-noche escena-noche">
      <div className="cielo sin-sol">
        <Ciudad meses={meses} />
        {children}
        {calle}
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
    </div>
  );
}
