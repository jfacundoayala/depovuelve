import { NOMBRE } from "./marca";

/** Rueda de carreta de Sarchí, el adorno típico de Costa Rica, dibujada con figuras simples. */
function Rueda({ x, y, r }: { x: number; y: number; r: number }) {
  const colores = ["#d94f30", "#f2b632", "#1f8a9e", "#3c9a5f"];
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#fff6e6" stroke="#5b3a1e" strokeWidth={r * 0.08} />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={`M0 0 L${r * 0.92} ${-r * 0.22} A${r * 0.95} ${r * 0.95} 0 0 1 ${r * 0.92} ${r * 0.22} Z`}
          fill={colores[i % 4]}
          transform={`rotate(${i * 45})`}
        />
      ))}
      <circle r={r * 0.42} fill="#fff6e6" stroke="#5b3a1e" strokeWidth={r * 0.05} />
      {Array.from({ length: 8 }, (_, i) => (
        <circle key={i} cx={r * 0.3} r={r * 0.06} fill={colores[(i + 2) % 4]} transform={`rotate(${i * 45 + 22.5})`} />
      ))}
      <circle r={r * 0.14} fill="#5b3a1e" />
    </g>
  );
}

/** Dibujo de la portada: atardecer, volcán y una casa tica; la llave del alquiler vuelve al inquilino. */
function Ilustracion() {
  return (
    <svg className="hero-dibujo" viewBox="0 0 360 300" role="img" aria-label="Atardecer con un volcán, palmeras y una casa; la llave y el depósito vuelven al inquilino">
      <defs>
        <linearGradient id="dv-cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffcf7a" />
          <stop offset="0.6" stopColor="#ff9a6b" />
          <stop offset="1" stopColor="#f7c59f" />
        </linearGradient>
        <clipPath id="dv-marco">
          <rect x="10" y="10" width="340" height="280" rx="28" />
        </clipPath>
      </defs>
      <g clipPath="url(#dv-marco)">
        <rect x="10" y="10" width="340" height="280" fill="url(#dv-cielo)" />
        <circle cx="250" cy="120" r="46" fill="#fff1c9" />
        <path d="M204 120 H296 M212 136 H288 M226 150 H274" stroke="#ffb27a" strokeWidth="5" strokeLinecap="round" />
        <path d="M10 210 L95 120 Q110 104 125 120 L210 210 Z" fill="#2f6f4f" />
        <path d="M95 120 Q110 104 125 120 L116 128 L110 120 L103 129 Z" fill="#e9e2d0" />
        <path d="M10 220 Q90 196 180 214 T350 206 V290 H10 Z" fill="#3c9a5f" />
        <path d="M10 250 Q100 236 190 252 T350 246 V290 H10 Z" fill="#1f8a9e" />
        <path d="M10 268 Q90 258 180 270 T350 264" fill="none" stroke="#a8e3e0" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(300 160)">
          <path d="M0 0 Q4 40 -2 92" stroke="#7a4b24" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M0 0 Q-30 -6 -44 12 Q-22 2 0 4 Q-18 18 -22 38 Q-6 18 2 4 Q22 12 30 32 Q24 10 4 2 Q30 -10 46 0 Q26 -18 2 -2 Q8 -26 -4 -38 Q0 -16 -2 0 Z" fill="#2f6f4f" />
        </g>
        <g transform="translate(120 168)">
          <rect x="0" y="30" width="92" height="62" rx="4" fill="#f4d35e" stroke="#5b3a1e" strokeWidth="3" />
          <path d="M-10 34 L46 0 L102 34 Z" fill="#d94f30" stroke="#5b3a1e" strokeWidth="3" strokeLinejoin="round" />
          <path d="M14 22 L46 4 M30 26 L56 10 M60 24 L80 12" stroke="#f08a6a" strokeWidth="2" />
          <rect x="36" y="56" width="22" height="36" rx="3" fill="#1f8a9e" stroke="#5b3a1e" strokeWidth="3" />
          <rect x="8" y="44" width="18" height="16" rx="2" fill="#a8e3e0" stroke="#5b3a1e" strokeWidth="2.5" />
          <rect x="66" y="44" width="18" height="16" rx="2" fill="#a8e3e0" stroke="#5b3a1e" strokeWidth="2.5" />
        </g>
        <path d="M232 238 Q290 252 300 214" fill="none" stroke="#fff6e6" strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" />
      </g>
      <g transform="translate(58 70) rotate(-18)">
        <rect x="18" y="-6" width="64" height="12" rx="6" fill="#f2b632" stroke="#5b3a1e" strokeWidth="3" />
        <path d="M66 6 V18 M76 6 V14" stroke="#5b3a1e" strokeWidth="4" strokeLinecap="round" />
      </g>
      <Rueda x={58} y={70} r={34} />
      <g transform="translate(318 236)">
        <circle r="26" fill="#f2b632" stroke="#5b3a1e" strokeWidth="3" />
        <text y="7" textAnchor="middle" fontSize="20" fontWeight="800" fill="#5b3a1e">$</text>
      </g>
    </svg>
  );
}

/** Portada: el problema, para quién es y por qué la plata se mueve así. */
export function ComoFunciona({ alProbar }: { alProbar?: () => void }) {
  return (
    <section className="portada">
      <div className="hero">
        <div className="hero-texto">
          <p className="hero-etiqueta">¡Pura vida! · Alquileres en Costa Rica</p>
          <h1>
            Entregás la llave,
            <br />
            <span>te vuelve el depósito.</span>
          </h1>
          <p>
            El depósito del alquiler queda guardado en dólares (USDC) en un contrato de Stellar, no en manos del
            propietario ni de la inmobiliaria. Si en 15 días nadie reclama con prueba, vuelve completo, y lo ves en
            colones.
          </p>
          <div className="botones">
            {alProbar ? (
              <button className="boton-claro" onClick={alProbar}>
                Probar sin billetera
              </button>
            ) : (
              <a className="boton boton-claro" href="#/garantias">
                Ver las garantías
              </a>
            )}
            <a className="boton boton-borde" href="#/transparencia">
              Ver la plata del contrato
            </a>
          </div>
        </div>
        <Ilustracion />
      </div>

      <div className="hero-pasos">
        <div>
          <strong>☀️ Depositás</strong>
          <span>La plata entra al contrato en USDC. Ni el propietario ni la inmobiliaria la pueden mover.</span>
        </div>
        <div>
          <strong>🌴 Vivís pura vida</strong>
          <span>Al terminar, un reclamo solo vale por rubro y con la huella de su prueba.</span>
        </div>
        <div>
          <strong>🔑 Te vuelve solo</strong>
          <span>Sin reclamo en 15 días, cualquiera ejecuta la devolución del 100 % al inquilino.</span>
        </div>
      </div>

      <h2>El problema</h2>
      <p className="bajada">
        Al alquilar, el inquilino deja un depósito de garantía. Mientras dura el contrato ese depósito queda en
        manos del propietario o de la inmobiliaria, y al irse el inquilino espera su buena voluntad para recuperarlo.{" "}
        {NOMBRE} escribe la forma de devolverlo en un contrato de Stellar: la plata queda guardada en
        USDC y solo sale por las reglas que firmaron todos.
      </p>

      <h2>Para quién</h2>
      <p>
        Para las inmobiliarias de Costa Rica que alquilan en dólares: dejan de custodiar depósitos ajenos y le ofrecen al
        inquilino una garantía que no depende de nadie. La inmobiliaria paga una tarifa fija por garantía. Si el
        propietario alquila directo, hace él de inmobiliaria.
      </p>

      <h2>Cómo se mueve la plata</h2>
      <ol className="pasos">
        <li>
          <strong>La inmobiliaria o el propietario crea la garantía y paga la tarifa.</strong> Carga inquilino,
          conciliador, árbitro, monto (sugerimos un mes de alquiler), fin del contrato, plazos y las huellas del
          contrato firmado y del acta de entrada, con el estado de la vivienda. Antes de crear, ve el historial
          público del inquilino. Aprueba al contrato por la tarifa (<code>approve</code>) y el contrato la cobra (
          <code>transfer_from</code>). Si cancela antes del depósito, la tarifa vuelve.
        </li>
        <li>
          <strong>El inquilino deposita en dos firmas.</strong> Comprueba que el acta de entrada es la que firmó,
          aprueba al contrato por el monto exacto y el contrato lo cobra. Recibe a cambio <em>recibos</em> rDEPO: un token que solo el contrato puede acuñar, que no se
          transfiere y que se quema a medida que la plata sale. La web muestra cada monto en colones; como el
          depósito queda en dólares, quien gana en colones puede recuperar más o menos colones según el tipo de
          cambio.
        </li>
        <li>
          <strong>La plata queda en el contrato.</strong> Nadie la puede sacar por fuera de las reglas: el contrato
          no tiene administrador ni se puede actualizar.
        </li>
        <li>
          <strong>Al terminar el alquiler:</strong>
          <ul>
            <li>Si nadie reclama en 15 días, cualquiera ejecuta la devolución del 100 % al inquilino.</li>
            <li>
              Si se reclama, es por rubro (renta, servicios, daños o limpieza) y cada uno con la huella de su prueba.
              Los daños se miden contra el acta de entrada, así el desgaste normal no se cobra. Lo que no se reclama
              vuelve en el acto.
            </li>
            <li>El inquilino acepta (se paga lo reclamado) o disputa. Si calla, el reclamo queda firme.</li>
            <li>
              En cualquier momento las partes pueden firmar un acuerdo: una lo propone con la huella del documento
              y la otra lo acepta con el mismo documento. La propuesta vale en la etapa en que se hizo: si la disputa
              avanza, hay que volver a proponer.
            </li>
            <li>
              Si disputa, van a conciliación, por ejemplo en una Casa de Justicia, que es gratuita. El conciliador no
              decide: registra el acta si hay acuerdo, que vale como cosa juzgada, o certifica que no lo hubo.
            </li>
            <li>
              Sin acuerdo, decide el árbitro que pactaron, entre cero y lo reclamado. Si no decide a tiempo, todo
              vuelve al inquilino. Toda disputa cierra antes de un año, el plazo en que prescriben las acciones del
              alquiler.
            </li>
            <li>
              Cada cierre suma al historial público del inquilino y de la inmobiliaria, sin datos personales: el inquilino lo lleva a su
              próximo alquiler, aunque no tenga fiador.
            </li>
          </ul>
        </li>
      </ol>

      <div className="botones">
        <a className="boton" href="#/crear">
          Crear una garantía
        </a>
        <a className="boton secundario" href="#/transparencia">
          Ver la plata del contrato
        </a>
      </div>

      <h2>Para probarlo en Testnet</h2>
      <ol>
        <li>
          Lo más rápido: tocá <strong>Probar sin billetera</strong>. Crea en tu navegador cuatro cuentas de Testnet
          (inmobiliaria, inquilino, conciliador y árbitro) con XLM y USDC de prueba, y cambiás de rol con un clic.
          En "Crear", un botón completa las cuentas y los documentos de ejemplo.
        </li>
        <li>O conectá una wallet (Freighter, xBull, Albedo, Lobstr y otras) en Testnet.</li>
        <li>Si tu cuenta no existe, activala con Friendbot desde el panel de arriba.</li>
        <li>Tocá "Aceptar USDC" y pedí USDC de prueba en el faucet de Circle, eligiendo la red Stellar.</li>
        <li>
          Necesitás cuatro cuentas: inmobiliaria (que puede ser el propietario), inquilino, conciliador y árbitro.
          Con los plazos en minutos, el caso entero se recorre en un rato.
        </li>
      </ol>
    </section>
  );
}
