// La misma casa en los tres momentos de un alquiler: entra el depósito, se vive
// con la luz prendida y, al entregar la llave, la plata vuelve a quien la puso.

const Persona = ({ x, valija }: { x: number; valija?: boolean }) => (
  <g className="p-persona">
    <circle cx={x} cy="139" r="8" />
    <path d={`M${x - 12} 188v-23q0 -14 12 -14t12 14v23z`} />
    {valija && <path className="p-valija" d={`M${x + 17} 168h20v20h-20zM${x + 23} 168v-5h8v5`} />}
  </g>
);

const Moneda = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle className="p-moneda" cx={x} cy={y} r="14" />
    <path className="p-signo" d={`M${x + 4.5} ${y - 4.5}q-4.5 -3 -8 -.6t0 5t7 2.6t0 5.2t-8.5 -.6M${x} ${y - 9.5}v19`} />
  </g>
);

export function EscenaPaso({ paso }: { paso: 0 | 1 | 2 }) {
  const noche = paso === 1;
  return (
    <svg className={`momento ${noche ? "momento-noche" : "momento-dia"}`} viewBox="0 0 360 200" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path className="k-cerro" d="M0 148 L74 100 L132 132 L236 76 L306 124 L360 98 V200 H0Z" />
      <circle className="k-astro" cx={paso === 0 ? 48 : 312} cy={noche ? 38 : 44} r={noche ? 13 : 18} />
      {noche && <path className="p-estrellas" d="M40 34h.1M92 62h.1M128 26h.1M236 30h.1M270 70h.1M66 88h.1" />}
      <path className="k-suelo" d="M0 188h360v12H0z" />
      <path className="k-tronco" d={paso === 2 ? "M66 188v-30" : "M296 188v-30"} />
      <circle className="k-copa" cx={paso === 2 ? 66 : 296} cy="152" r="19" />

      <path className="p-chimenea" d="M212 76h15v34h-15z" />
      {noche && <path className="p-humo" d="M220 68q-8 -9 0 -17t0 -17" />}
      <path className="k-techo" d="M100 118 L180 62 L260 118Z" />
      <path className="k-pared" d="M108 118h144v70H108z" />
      <path className="k-vidrio" d="M122 134h32v27h-32zM206 134h32v27h-32z" />
      {noche && (
        <g className="e-silueta" stroke="none">
          <circle cx="131" cy="146" r="4" />
          <path d="M124.5 161v-5q0 -6 6.5 -6t6.5 6v5z" />
          <path d="M229 161v-8q-8 0 -7 -9q7 1 7 8q0 -9 7 -10q1 10 -6 11v8z" />
        </g>
      )}
      <path className="k-marco" d="M138 134v27M222 134v27" />
      <path className="k-puerta" d="M166 139h28v49h-28z" />
      {paso === 2 ? (
        <path className="k-llave" d="M187 157a4.5 4.5 0 1 1 -.1 0zM187 166v12M187 173h5M187 177.5h5" />
      ) : (
        <circle className="k-llave" cx="188" cy="165" r="2.2" />
      )}

      {paso === 0 && (
        <>
          <path className="p-camino" d="M58 122q26 -76 90 -52" />
          <path className="p-punta" d="M140 60l10 11l-14 4" />
          <Moneda x={86} y={72} />
          <Persona x={52} />
        </>
      )}
      {paso === 2 && (
        <>
          <path className="p-camino" d="M214 72q66 -26 87 48" />
          <path className="p-punta" d="M291 113l11 9l5 -13" />
          <Moneda x={272} y={74} />
          <Persona x={302} valija />
        </>
      )}
    </svg>
  );
}
