import { memo } from "react";

// La ciudad detrás del edificio, al atardecer. Cuantos más meses, más ventanas
// prendidas. Es un dibujo fijo: siempre sale igual.

const azar = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

const ANCHO = 1600;
const ALTO = 420;

type Casa = { x: number; w: number; h: number; ventanas: { x: number; y: number; turno: number }[] };

const CASAS: Casa[] = [];
for (let x = -10, i = 1; x < ANCHO; i++) {
  const w = 46 + Math.round(azar(i) * 62);
  const h = 54 + Math.round(azar(i + 40) * 128);
  const ventanas: Casa["ventanas"] = [];
  for (let vx = x + 10; vx < x + w - 14; vx += 17)
    for (let vy = ALTO - h + 14; vy < ALTO - 18; vy += 22) ventanas.push({ x: vx, y: vy, turno: azar(vx * 3.1 + vy * 7.7) * 30 });
  CASAS.push({ x, w, h, ventanas });
  x += w + (azar(i + 90) > 0.7 ? 16 : 3);
}

/** Son cientos de ventanas: se vuelve a dibujar solo si cambia cuántas van prendidas. */
export const Ciudad = memo(function Ciudad({ meses }: { meses: number }) {
  return (
    <svg className="ciudad" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path className="c-lejos" d="M0 250 L150 176 L262 214 L430 92 L548 168 L690 120 L846 206 L1010 134 L1172 60 L1330 168 L1470 122 L1600 190 V420 H0Z" />
      <path className="c-cerca" d="M0 318 L190 246 L360 292 L560 214 L760 286 L960 228 L1160 270 L1380 204 L1600 272 V420 H0Z" />
      {CASAS.map((c) => (
        <g key={c.x}>
          <rect className="c-casa" x={c.x} y={ALTO - c.h} width={c.w} height={c.h} />
          {c.ventanas.map((v) => (
            <rect key={`${v.x}-${v.y}`} className={v.turno < meses + 2 ? "c-ventana prendida" : "c-ventana"} x={v.x} y={v.y} width="7" height="10" />
          ))}
        </g>
      ))}
    </svg>
  );
});
