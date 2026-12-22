import { Check, Plus } from "lucide-react";
import { Edificio } from "../ui/Edificio";
import { EscenaPaso } from "../ui/EscenaPaso";

const PASOS = [
  {
    cuando: "Al firmar",
    titulo: "Depositás",
    texto: "El inquilino deja el depósito en el contrato, en USDC. Ni el propietario ni la inmobiliaria lo pueden mover.",
  },
  {
    cuando: "Mientras alquilás",
    titulo: "Vivís tranquilo",
    texto: "Para descontar algo hay que reclamarlo por rubro y con su prueba. Lo que no se reclama vuelve en el acto.",
  },
  {
    cuando: "Al entregar la llave",
    titulo: "Te vuelve",
    texto: "Si nadie reclama en el plazo que firmaron, por ejemplo 15 días, cualquiera puede ejecutar la devolución completa al inquilino.",
  },
];

const PREGUNTAS = [
  {
    p: "¿Quién crea la garantía y cuánto cuesta?",
    r: "La inmobiliaria, o el propietario si alquila directo. Carga las partes, el monto, la fecha de fin y las huellas del contrato firmado y del acta de entrada. Paga una tarifa fija, que vuelve si cancela antes del depósito.",
  },
  {
    p: "¿Qué recibe el inquilino al depositar?",
    r: "Recibos rDEPO, uno por cada USDC. Solo el contrato los puede crear, no se transfieren y se queman a medida que la plata sale. La web muestra cada monto también en colones; el depósito queda en dólares, así que en colones puede variar con el tipo de cambio.",
  },
  {
    p: "¿Qué se puede descontar?",
    r: "Renta impaga, servicios, daños y limpieza, cada uno con la huella de su prueba. Los daños se miden contra el acta de entrada, así el desgaste normal no se cobra.",
  },
  {
    p: "¿Y si no se ponen de acuerdo?",
    r: "Primero va a conciliación, por ejemplo en una Casa de Justicia, que es gratuita. Si no hay acuerdo, decide el árbitro que pactaron, entre cero y lo reclamado. Si no decide a tiempo, todo vuelve al inquilino. En cualquier etapa las partes pueden firmar un reparto.",
  },
  {
    p: "¿Qué pasa si alguien no contesta?",
    r: "Cada etapa tiene una salida. Si la inmobiliaria no reclama, vuelve todo. Si el inquilino no responde un reclamo, queda firme. Nadie puede trabar la plata quedándose callado.",
  },
  {
    p: "¿Qué queda público?",
    r: "Montos, direcciones y huellas de documentos. No se guardan datos personales. Cada cierre suma al historial de la cuenta, que el inquilino puede mostrar en su próximo alquiler.",
  },
];

const EJEMPLO = [
  ["Depositado", "3 mar"],
  ["Entregó la llave", "1 nov"],
  ["15 días sin reclamos", "16 nov"],
];

/** Portada: qué hace, cómo se mueve la plata y las dudas más comunes. */
export function ComoFunciona({ alProbar }: { alProbar?: () => void }) {
  return (
    <>
      <section className="overflow-hidden border-b border-linea">
        <div className="mx-auto grid max-w-[74rem] items-end gap-x-6 px-6 lg:grid-cols-[minmax(0,1fr)_36rem]">
          <div className="self-center py-14 lg:py-20">
            <h1 className="text-[clamp(2.7rem,5.4vw,4.1rem)]! leading-[1.02]! tracking-[-0.04em]!">
              Entregás la llave y te vuelve el depósito.
            </h1>
            <p className="mt-6 max-w-[40ch] text-xl text-suave">
              El depósito de tu alquiler en Costa Rica queda en un contrato de Stellar, no en el bolsillo de nadie.
            </p>
            <div className="botones mt-8">
              {alProbar && <button onClick={alProbar}>Probar sin billetera</button>}
              <a className={alProbar ? "boton secundario" : "boton"} href="#/garantias">
                Ver las garantías
              </a>
            </div>
          </div>
          <div className="relative flex flex-col-reverse gap-8 lg:block lg:pt-10">
            <Edificio marcado={{ piso: 7, ventana: 4 }} className="mx-auto w-full max-w-[19rem] lg:mr-0 lg:max-w-[28rem]" />
            {/* La ficha es del departamento pintado en el edificio. */}
            <div className="ficha p-5 lg:absolute lg:bottom-14 lg:left-0 lg:w-[17.5rem]">
              <p className="flex items-center gap-2 text-[0.95rem] text-suave">
                <span className="h-3.5 w-3 bg-petroleo" aria-hidden /> Así termina un depósito
              </p>
              <p className="mt-1 text-[2.3rem] leading-tight font-semibold tracking-[-0.035em] tabular-nums">
                1.200 <span className="text-base font-medium tracking-normal text-suave">USDC</span>
              </p>
              <ol className="mt-3 text-[0.95rem]">
                {EJEMPLO.map(([que, cuando]) => (
                  <li key={que} className="flex justify-between gap-3 border-t border-linea py-2">
                    <span>{que}</span>
                    <span className="text-suave">{cuando}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-1 flex items-center gap-2 rounded-[10px] bg-petroleo-claro px-3 py-2.5 font-semibold text-petroleo">
                <Check size={18} strokeWidth={2.6} aria-hidden /> Volvió entero
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="franja">
        <h2>Del primer día al último</h2>
        {/* La línea une los tres momentos: horizontal en pantalla grande, vertical en celular. */}
        <ol className="mt-8 grid md:mt-10 md:grid-cols-3 md:gap-x-8">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="relative pb-11 pl-8 last:pb-0 md:pb-0 md:pl-0">
              <EscenaPaso paso={i as 0 | 1 | 2} />
              <span
                className={`absolute bg-petroleo max-md:top-3 max-md:left-[0.4375rem] max-md:w-0.5 md:hidden ${i === PASOS.length - 1 ? "max-md:h-0" : "max-md:-bottom-3"}`}
                aria-hidden
              />
              <p className="mt-5 font-semibold text-petroleo md:mt-6 md:flex md:items-center md:gap-3">
                <i className="size-4 flex-none rounded-full border-[3px] border-petroleo bg-fondo max-md:absolute max-md:top-0 max-md:left-0" aria-hidden />
                <span className="whitespace-nowrap">{p.cuando}</span>
                {i < PASOS.length - 1 && <i className="h-0.5 flex-1 bg-petroleo max-md:hidden md:-mr-[1.25rem]" aria-hidden />}
              </p>
              <h3 className="mt-2 text-[1.6rem]! md:mt-3">{p.titulo}</h3>
              <p className="mt-2 max-w-[40ch] text-suave">{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="escena-noche">
        <div className="mx-auto grid max-w-[74rem] items-end gap-x-10 px-6 md:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="self-center py-14 md:py-20">
            <h2 className="cifra-grande text-[clamp(2.5rem,5.4vw,4.2rem)]! tracking-[-0.045em]!">Y mientras tanto, rinde</h2>
            <p className="mt-5 max-w-[46ch] text-lg text-niebla">
              Un depósito puede quedar quieto años. Si lo eligen al firmar, el contrato lo invierte en el vault mientras dura el alquiler, y lo que
              rinde o pierde es del inquilino: cada vez que rinde se enciende un piso. En Testnet, el rendimiento es simulado.
            </p>
            <a className="boton boton-claro mt-8" href="#/rendimiento">
              Ver el vault
            </a>
          </div>
          <Edificio noche veces={7} className="mx-auto w-full max-w-[20rem] md:mt-12 md:max-w-none" />
        </div>
      </section>

      <section className="franja grid gap-x-14 gap-y-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div>
          <h2>Lo que suelen preguntar</h2>
          <p className="mt-4 text-suave">
            Para probarlo entero, tocá «Probar sin billetera»: crea en tu navegador cuatro cuentas de Testnet y cambiás de
            rol con un clic.
          </p>
        </div>
        <div className="border-t border-linea">
          {PREGUNTAS.map((x) => (
            <details key={x.p} className="pregunta">
              <summary>
                {x.p}
                <Plus size={22} aria-hidden />
              </summary>
              <p>{x.r}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
