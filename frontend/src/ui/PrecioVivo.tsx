import { useEffect, useState, type ReactNode } from "react";
import { blend, conDecimales, tasaEn, type Pool } from "../dominio/blend";

/** Cada cuánto se vuelve a preguntar a la red. Entre medio, se sigue la cuenta de Blend. */
const CADA_MS = 15_000;

/** Los números del pool. `undefined` mientras carga, `null` si falló la primera lectura. */
export function usePool(version = 0): Pool | null | undefined {
  const [pool, setPool] = useState<Pool | null>();
  useEffect(() => {
    let vivo = true;
    const pedir = () =>
      blend
        .pool()
        .then((p) => vivo && setPool(p))
        .catch(() => vivo && setPool((antes) => antes ?? null));
    void pedir();
    const reloj = setInterval(() => void pedir(), CADA_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [version]);
  return pool;
}

/** Diferencia entre este reloj y el de la red. Se fija una vez: si no, el precio saltaría en cada lectura. */
let desfase: number | undefined;

/** Lo que vale una share en este instante, con 12 decimales. */
export function tasaAhora(pool: Pool): number {
  const ahora = Date.now() / 1000;
  desfase ??= ahora - pool.hora;
  return tasaEn(pool, ahora - desfase);
}

/** Lo mismo, pero siguiendo. */
function useTasaViva(pool: Pool | null | undefined): number | undefined {
  const [, latir] = useState(0);
  useEffect(() => {
    if (!pool) return;
    const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reloj = setInterval(() => latir((n) => n + 1), calmo ? 5_000 : 80);
    return () => clearInterval(reloj);
  }, [pool]);
  return pool ? tasaAhora(pool) : undefined;
}

/** Un número que corre con la tasa. Va aparte para que solo él se redibuje, y no la pantalla entera. */
export function ConTasa({ pool, children }: { pool: Pool | null | undefined; children: (tasa: number | undefined) => ReactNode }) {
  return <>{children(useTasaViva(pool))}</>;
}

/** El precio de una share, subiendo. Un lector de pantalla recibe el valor quieto. */
export function PrecioVivo({ pool, className }: { pool: Pool | null | undefined; className?: string }) {
  const tasa = useTasaViva(pool);
  if (pool === null) return <span className={className}>Sin datos</span>;
  if (!pool || tasa === undefined) return <span className={className}>…</span>;
  return (
    <span className={className}>
      <span aria-hidden>{conDecimales(tasa)}</span>
      <span className="solo-lector">{conDecimales(pool.tasa)} USDC, y subiendo</span>
    </span>
  );
}
