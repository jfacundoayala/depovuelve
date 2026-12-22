import { useEffect, useState } from "react";
import { lectura, type Historial } from "../stellar";

/** Texto corto del historial público de una cuenta. Solo cuenta garantías cerradas. */
export function textoHistorial(h: Historial): string {
  const partes: string[] = [];
  if (h.como_inquilino > 0) {
    const n = h.como_inquilino;
    const completas =
      h.devueltas_completas === n
        ? n === 1
          ? "devuelta sin descuentos"
          : "todas devueltas sin descuentos"
        : `${h.devueltas_completas} ${h.devueltas_completas === 1 ? "devuelta" : "devueltas"} sin descuentos`;
    partes.push(`${n} ${n === 1 ? "garantía" : "garantías"} como inquilino, ${completas}`);
  }
  if (h.como_dueno > 0) {
    partes.push(`${h.como_dueno} como inmobiliaria o propietario, con reclamo en ${h.con_reclamo}`);
  }
  if (partes.length === 0) return "Sin garantías cerradas todavía.";
  const disputas = h.disputas === 0 ? "sin disputas" : `${h.disputas} con disputa`;
  return `${partes.join(" · ")} · ${disputas}.`;
}

type Props = {
  cuenta: string;
  titulo: string;
  /** Cambia después de cada transacción, para volver a leerlo. */
  version?: number;
};

/** Historial público de una cuenta, leído del contrato. Sin datos personales. */
export function HistorialDe({ cuenta, titulo, version }: Props) {
  const [leido, setLeido] = useState<{ cuenta: string; h: Historial }>();
  useEffect(() => {
    let vivo = true;
    lectura
      .historial(cuenta)
      .then((h) => vivo && setLeido({ cuenta, h }))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [cuenta, version]);
  // Mientras se vuelve a leer queda el anterior, si es de la misma cuenta.
  if (leido?.cuenta !== cuenta) return null;
  return (
    <small className="historial">
      <strong>{titulo}:</strong> {textoHistorial(leido.h)}
    </small>
  );
}
