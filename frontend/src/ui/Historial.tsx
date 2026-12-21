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

/** Historial público de una cuenta, leído del contrato. Sin datos personales. */
export function HistorialDe({ cuenta, titulo }: { cuenta: string; titulo: string }) {
  const [h, setH] = useState<Historial>();
  useEffect(() => {
    let vivo = true;
    setH(undefined);
    lectura
      .historial(cuenta)
      .then((x) => vivo && setH(x))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [cuenta]);
  if (!h) return null;
  return (
    <small className="historial">
      <strong>{titulo}:</strong> {textoHistorial(h)}
    </small>
  );
}
