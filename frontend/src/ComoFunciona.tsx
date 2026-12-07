import { NOMBRE } from "./marca";

/** Portada: el problema, para quién es y por qué la plata se mueve así. */
export function ComoFunciona() {
  return (
    <section className="portada">
      <h1>La garantía del alquiler, en dólares y con reglas que se cumplen solas</h1>
      <p className="bajada">
        Desde el DNU 70/2023, el Código Civil y Comercial deja que inquilino y propietario pacten libremente el
        monto, la moneda y <em>la forma en que se devuelve</em> el depósito en garantía (art. 1196). Hoy ese
        depósito queda en el bolsillo del propietario o de la inmobiliaria, y al irse el inquilino espera su buena
        voluntad. {NOMBRE} escribe la forma de devolverlo en un contrato de Stellar: la plata queda guardada en
        USDC y solo sale por las reglas que firmaron todos.
      </p>

      <h2>Para quién</h2>
      <p>
        Para las inmobiliarias que alquilan en dólares en CABA: dejan de custodiar depósitos ajenos y le ofrecen al
        inquilino una garantía que no depende de nadie. La inmobiliaria paga una tarifa fija por garantía. Si el
        propietario alquila directo, hace él de inmobiliaria.
      </p>

      <h2>Cómo se mueve la plata</h2>
      <ol className="pasos">
        <li>
          <strong>La inmobiliaria crea la garantía y paga la tarifa.</strong> Carga propietario, inquilino, mediador,
          árbitro, monto, fin del alquiler, plazos y la huella del contrato firmado. Aprueba al contrato por la
          tarifa (<code>approve</code>) y el contrato la cobra (<code>transfer_from</code>). Si cancela antes del
          depósito, la tarifa vuelve.
        </li>
        <li>
          <strong>El inquilino deposita en dos firmas.</strong> Aprueba al contrato por el monto exacto y el
          contrato lo cobra. Recibe a cambio <em>recibos</em> rUSDC: un token que solo el contrato puede acuñar,
          que no se transfiere y que se quema a medida que la plata sale. En ese momento la tarifa pasa a la
          tesorería.
        </li>
        <li>
          <strong>La plata queda en el contrato.</strong> Nadie la puede sacar por fuera de las reglas: el contrato
          no tiene administrador ni se puede actualizar. En mainnet lo guardado puede rendir en una bóveda, y el
          interés es del inquilino.
        </li>
        <li>
          <strong>Al terminar, se reparte según lo que pase:</strong>
          <ul>
            <li>Si nadie reclama a tiempo, cualquiera ejecuta la devolución del 100 % al inquilino.</li>
            <li>Si la inmobiliaria reclama, deja la huella de la prueba. Lo que no reclama vuelve en el acto.</li>
            <li>El inquilino acepta (se paga lo reclamado) o disputa. Si calla, el reclamo queda firme.</li>
            <li>
              En cualquier momento las partes pueden firmar un acuerdo: una lo propone con la huella del documento
              y la otra lo acepta con el mismo documento.
            </li>
            <li>
              Si disputa, hay mediación previa, como pide la Ley 26.589. El mediador no decide: registra el acta si
              hay acuerdo, o certifica que no lo hubo.
            </li>
            <li>
              Sin acuerdo, decide el árbitro que pactaron en el contrato, entre cero y lo reclamado. Si no decide a
              tiempo, todo vuelve al inquilino.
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
        <li>Conectá una wallet (Freighter, xBull, Albedo, Lobstr y otras) en Testnet.</li>
        <li>Si tu cuenta no existe, activala con Friendbot desde el panel de arriba.</li>
        <li>Tocá "Aceptar USDC" y pedí USDC de prueba en el faucet de Circle, eligiendo la red Stellar.</li>
        <li>
          Necesitás cuatro cuentas: inmobiliaria (que puede ser el propietario), inquilino, mediador y árbitro. Con
          plazos en minutos, el caso entero se recorre en un rato.
        </li>
      </ol>
    </section>
  );
}
