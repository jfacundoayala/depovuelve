// El edificio de DepoVuelve. Tiene 12 pisos: en el ejemplo de la portada cada uno
// es un mes; con una cuenta conectada, un accrue. Los colores están en estilos.css.

export const PISOS = 12;

/** Cuántos pisos van encendidos: con 12 el edificio queda entero y después vuelve a empezar. */
export const encendidos = (veces: number) => (veces === 0 ? 0 : ((veces - 1) % PISOS) + 1);

const PISO = 40;
const BASE = 560;
const VANOS = [
  { x: 84, w: 30 },
  { x: 134, w: 36 },
  { x: 172, w: 36 },
  { x: 210, w: 36 },
  { x: 266, w: 30 },
];

/** Lo que se ve adentro de cada departamento, fijo para cada ventana. */
function Adentro({ tipo, x, y, w }: { tipo: number; x: number; y: number; w: number }) {
  const piso = y + 26;
  if (tipo === 0) return <path className="e-cortina" d={`M${x} ${y}h${w * 0.36}q-1 13 -3 26h-${w * 0.36 - 3}z`} />;
  if (tipo === 1)
    return (
      <g className="e-silueta">
        <path d={`M${x + w - 9} ${piso}v-9`} strokeWidth="1.4" />
        <path d={`M${x + w - 9} ${piso - 8}q-7 -1 -6 -8q6 1 6 8q0 -8 6 -9q1 8 -6 9z`} stroke="none" />
      </g>
    );
  if (tipo === 2)
    return (
      <g className="e-silueta">
        <path d={`M${x + w / 2} ${y}v6`} strokeWidth="1" />
        <path d={`M${x + w / 2 - 5} ${y + 10}a5 5 0 0 1 10 0z`} stroke="none" />
      </g>
    );
  if (tipo === 3)
    return (
      <g className="e-silueta" stroke="none">
        <circle cx={x + w * 0.35} cy={piso - 16} r="3.1" />
        <path d={`M${x + w * 0.35 - 5} ${piso}v-7q0 -5 5 -5t5 5v7z`} />
      </g>
    );
  return null;
}

function Arbol({ x, r }: { x: number; r: number }) {
  return (
    <g>
      <path className="e-tronco" d={`M${x} 612v-${r * 1.9}`} />
      <circle className="e-copa" cx={x} cy={612 - r * 2.1} r={r} />
      <circle className="e-copa" cx={x + r * 0.6} cy={612 - r * 1.55} r={r * 0.68} />
    </g>
  );
}

type Props = {
  /** Cuántas veces se encendió un piso (meses o accrues). Sin este dato, el edificio se ve entero. */
  veces?: number;
  noche?: boolean;
  /** Un departamento pintado con el color de la marca: piso (desde 0) y ventana. */
  marcado?: { piso: number; ventana: number };
  titulo?: string;
} & React.SVGProps<SVGSVGElement>;

export function Edificio({ veces = PISOS, noche = false, marcado, titulo, className = "", ...svg }: Props) {
  const n = encendidos(veces);
  return (
    <svg
      viewBox="0 0 440 616"
      {...svg}
      className={`edificio ${noche ? "noche" : ""} ${className}`}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={!titulo}
    >
      {/* Azotea */}
      <path className="e-linea" d="M268 74V22M260 34h16M263 27h10" />
      <path className="e-lado" d="M186 74V48h16v26z" />
      <path className="e-frente" d="M112 74V48h74v26z" />
      <path className="e-losa" d="M108 44h98v5h-98z" />
      <path className="e-vidrio" d="M124 56h13v18h-13z" />

      {/* Cuerpo: frente y costado en sombra */}
      <path className="e-lado" d="M310 80h54v532h-54z" />
      <path className="e-frente" d="M70 80h240v532H70z" />
      <path className="e-losa" d="M64 72h304v8H64z" />

      {Array.from({ length: PISOS }, (_, f) => {
        const y = BASE - (f + 1) * PISO;
        const prendido = f < n;
        return (
          <g key={f} className={prendido ? "e-piso prendido" : "e-piso"}>
            {VANOS.map((v, i) => {
              const tipo = (f * 7 + i * 5 + f * i * 3) % 6;
              const demora = { transitionDelay: `${i * 130}ms` };
              const es = marcado?.piso === f && marcado.ventana === i;
              return (
                <g key={i}>
                  <rect className={es ? "e-marcado" : "e-vidrio"} x={v.x} y={y + 7} width={v.w} height="26" />
                  <g className="e-luz" style={demora}>
                    <rect className={tipo % 2 ? "e-calida" : "e-clara"} x={v.x} y={y + 7} width={v.w} height="26" />
                    <Adentro tipo={tipo} x={v.x} y={y + 7} w={v.w} />
                  </g>
                  <path className="e-marco" d={`M${v.x + v.w / 2} ${y + 7}v26`} />
                </g>
              );
            })}
            {/* Balcón */}
            <path className="e-reja" d={`M126 ${y + 23}h128M${Array.from({ length: 17 }, (_, i) => `${128 + i * 7.75} ${y + 23}v12`).join("M")}`} />
            <path className="e-losa" d={`M122 ${y + 35}h136v5H122z`} />
            <path className="e-junta" d={`M70 ${y + 40}h240`} />
            {/* Costado */}
            <rect className="e-vidrio-lado" x="326" y={y + 9} width="20" height="20" />
            <g className="e-luz" style={{ transitionDelay: "650ms" }}>
              <rect className="e-calida-lado" x="326" y={y + 9} width="20" height="20" />
            </g>
          </g>
        );
      })}

      {/* Planta baja */}
      <path className="e-zocalo" d="M70 560h240v52H70z" />
      <path className="e-zocalo-lado" d="M310 560h54v52h-54z" />
      <path className="e-hall" d="M166 574h48v38h-48z" />
      <path className="e-marco" d="M190 574v38" />
      <path className="e-losa" d="M152 566h76v6h-76z" />
      <path className="e-hall-chico" d="M88 576h46v18H88zM246 576h46v18h-46z" />

      <Arbol x={30} r={17} />
      <Arbol x={396} r={21} />
      <path className="e-calle" d="M0 613h440" />
    </svg>
  );
}
