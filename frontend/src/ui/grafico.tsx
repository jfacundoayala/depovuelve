import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";

export type Punto = { accrue: number; precio: number };
const num = (n: number, d: number) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });

const ALTO = 300;
const MARGEN = { arriba: 16, derecha: 58, abajo: 34, izquierda: 22 };

/** Marcas redondas para el eje del precio: 1,00, 1,05, 1,10… */
export function marcasDePrecio(min: number, max: number): number[] {
  const paso = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((s) => (max - min) / s <= 4) ?? (max - min) / 4;
  const desde = Math.floor(min / paso + 1e-9);
  return Array.from({ length: Math.floor(max / paso + 1e-9) - desde + 2 }, (_, i) => (desde + i) * paso);
}

/** El precio por share, un escalón por cada `accrue`. SVG a mano: una librería de gráficos pesa 100 veces más. */
export default function GraficoPrecio({ puntos }: { puntos: Punto[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  const [mirado, setMirado] = useState<Punto>();
  useLayoutEffect(() => {
    const medir = () => setAncho(caja.current!.clientWidth);
    medir();
    const o = new ResizeObserver(medir);
    o.observe(caja.current!);
    return () => o.disconnect();
  }, []);

  const ultimo = puntos[puntos.length - 1];
  const hasta = Math.max(12, Math.ceil(ultimo.accrue / 12) * 12);
  // Un tramo más para que el último escalón se vea plano hasta hoy.
  const fin = Math.min(hasta, ultimo.accrue + 0.5);
  const marcas = marcasDePrecio(Math.min(...puntos.map((p) => p.precio)), ultimo.precio);
  const [abajo, arriba] = [marcas[0], marcas[marcas.length - 1]];

  const x = (accrue: number) => MARGEN.izquierda + (accrue / hasta) * (ancho - MARGEN.izquierda - MARGEN.derecha);
  const y = (precio: number) => ALTO - MARGEN.abajo - ((precio - abajo) / (arriba - abajo)) * (ALTO - MARGEN.abajo - MARGEN.arriba);
  const linea = puntos.map((p, i) => (i === 0 ? `M${x(p.accrue)},${y(p.precio)}` : `H${x(p.accrue)}V${y(p.precio)}`)).join("") + `H${x(fin)}`;
  const piso = y(abajo);

  function mover(e: PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const accrue = ((px - MARGEN.izquierda) / (ancho - MARGEN.izquierda - MARGEN.derecha)) * hasta;
    setMirado(puntos.filter((p) => p.accrue <= Math.max(accrue, puntos[0].accrue)).at(-1));
  }

  return (
    <div ref={caja} className="relative" style={{ height: ALTO }}>
      {ancho > 0 && (
        <svg
          width={ancho} height={ALTO} role="img" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setMirado(undefined)}
          aria-label={`Precio por share: ${puntos.map((p) => `${p.accrue === 0 ? "inicio" : `accrue ${p.accrue}`}, ${num(p.precio, 4)}`).join("; ")}.`}
        >
          {marcas.map((m) => (
            <g key={m}>
              <line x1={0} x2={ancho - MARGEN.derecha + 6} y1={y(m)} y2={y(m)} stroke="var(--color-linea)" />
              <text x={ancho} y={y(m)} dy="0.35em" textAnchor="end" fontSize={14} fill="var(--color-suave)">{num(m, 2)}</text>
            </g>
          ))}
          {[0, 3, 6, 9, 12].map((m) => (m * hasta) / 12).map((m) => (
            <text key={m} x={x(m)} y={ALTO - 8} textAnchor="middle" fontSize={14} fill="var(--color-suave)">
              {m === 0 ? "inicio" : `accrue ${m}`}
            </text>
          ))}
          <path d={`${linea}V${piso}H${x(puntos[0].accrue)}Z`} fill="var(--color-petroleo)" fillOpacity={0.09} />
          <path d={linea} fill="none" stroke="var(--color-petroleo)" strokeWidth={3} />
          {mirado && <line x1={x(mirado.accrue)} x2={x(mirado.accrue)} y1={MARGEN.arriba} y2={piso} stroke="var(--color-petroleo)" strokeDasharray="3 4" />}
          <circle cx={x(fin)} cy={y(ultimo.precio)} r={6} fill="var(--color-petroleo)" stroke="#fff" strokeWidth={2} />
        </svg>
      )}
      {mirado && (
        <div
          className="pointer-events-none absolute rounded-lg bg-noche px-3 py-2 whitespace-nowrap text-white"
          style={{ left: Math.min(x(mirado.accrue) + 10, ancho - 150), top: MARGEN.arriba }}
        >
          {mirado.accrue === 0 ? "Inicio" : `Accrue ${mirado.accrue}`}: <strong>{num(mirado.precio, 4)}</strong>
        </div>
      )}
    </div>
  );
}
