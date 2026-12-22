import { Plus } from "lucide-react";

/** Cierra la última fila de la grilla de garantías con un terreno vacío. Si la fila ya está completa, no aparece. */
export function TerrenoLibre({ tarjetas }: { tarjetas: number }) {
  // La grilla tiene dos columnas en pantalla mediana y tres en la grande.
  const enDos = tarjetas % 2 ? "md:flex" : "md:hidden";
  const enTres = ["min-[66rem]:hidden", "min-[66rem]:flex min-[66rem]:col-span-2", "min-[66rem]:flex"][tarjetas % 3];
  return (
    <a href="#/crear" className={`terreno hidden flex-col justify-center overflow-hidden rounded-[16px] border-2 border-dashed border-[#9fb6bc] hover:border-petroleo hover:bg-white ${enDos} ${enTres}`}>
      <svg className="block h-[8.6rem] w-full flex-none" viewBox="0 0 360 150" preserveAspectRatio="xMidYMax meet" aria-hidden>
        <path d="M66 138V78L130 32L194 78V138" fill="none" stroke="#7fa5ac" strokeWidth="2.5" strokeDasharray="7 7" />
        <path d="M118 138V98h24v40" fill="none" stroke="#7fa5ac" strokeWidth="2.5" strokeDasharray="7 7" />
        <path d="M242 138v-24" stroke="#7fa5ac" strokeWidth="3" />
        <circle cx="242" cy="106" r="15" fill="#c9dadd" />
        <path d="M20 138h320" stroke="#a9c3c7" strokeWidth="3" />
      </svg>
      <span className="flex flex-col items-center gap-2 p-6 text-center">
        <strong className="text-2xl font-semibold tracking-[-0.03em]">Acá va la próxima casa</strong>
        <span className="max-w-[36ch] text-suave">Cargás las partes, el monto y la fecha de fin. El inquilino deposita después.</span>
        <span className="mt-2 inline-flex items-center gap-2 font-semibold text-petroleo">
          <Plus size={19} aria-hidden /> Crear garantía
        </span>
      </span>
    </a>
  );
}
