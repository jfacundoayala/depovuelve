// La casa de cada garantía. Con plata guardada tiene la luz prendida; cerrada,
// es de día y la llave quedó en la puerta.
import type { Estado } from "../stellar";

const TECHOS = ["M60 78 L130 30 L200 78Z", "M54 78 V46 H206 V78Z", "M54 78 L54 34 L206 60 V78Z"];

export function Casita({ id, estado }: { id: number; estado: Estado }) {
  const luz = estado !== "Cerrada" && estado !== "Cancelada";
  return (
    <svg className={`casita ${luz ? "de-noche" : "de-dia"}`} viewBox="0 0 360 150" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path className="k-cerro" d="M0 104 L74 62 L132 92 L226 38 L300 84 L360 58 V150 H0Z" />
      <circle className="k-astro" cx={luz ? 304 : 296} cy="34" r={luz ? 10 : 15} />
      <path className="k-techo" d={TECHOS[id % TECHOS.length]} />
      <path className="k-pared" d="M66 78h128v60H66z" />
      <path className="k-vidrio" d="M80 92h26v22H80zM154 92h26v22h-26z" />
      <path className="k-marco" d="M93 92v22M167 92v22" />
      <path className="k-puerta" d="M118 96h24v42h-24z" />
      {luz ? (
        <circle className="k-llave" cx="137" cy="118" r="1.8" />
      ) : (
        <path className="k-llave" d="M137 113a4 4 0 1 1-.1 0zM137 121v11M137 127h4M137 131h4" />
      )}
      <circle className="k-copa" cx={228 + (id % 3) * 10} cy="112" r={13 + (id % 2) * 4} />
      <path className="k-tronco" d={`M${228 + (id % 3) * 10} 138v-22`} />
      <path className="k-suelo" d="M0 138h360v12H0z" />
    </svg>
  );
}
