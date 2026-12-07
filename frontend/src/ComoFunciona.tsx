import { NOMBRE } from "./marca";

/** Portada: el problema, para quién es y por qué la plata se mueve así. */
export function ComoFunciona() {
  return (
    <section className="portada">
      <h1>La garantía del alquiler, en dólares y con reglas que se cumplen solas</h1>
      <p className="bajada">
        Desde el DNU 70/2023, el Código Civil y Comercial deja que inquilino y propietario pacten libremente el
        monto, la moneda y <em>la forma en que se devuelve</em> el depósito en garantía (art. 1196). Si el contrato
        no lo dice claro, el inquilino queda esperando la buena voluntad del propietario. {NOMBRE} escribe esa
        forma en un contrato de Stellar: la plata queda guardada y solo sale por las reglas que firmaron los dos.
      </p>

      <ol className="pasos">
        <li>
          <strong>El propietario crea la garantía.</strong> Pone inquilino, mediador, monto en USDC, fin del alquiler,
          plazos y la huella del contrato firmado.
        </li>
        <li>
          <strong>El inquilino deposita en dos firmas.</strong> Primero aprueba al contrato por el monto exacto
          (<code>approve</code>). Después el contrato lo cobra con <code>transfer_from</code>. Nunca puede cobrar más.
        </li>
        <li>
          <strong>La plata queda en el contrato.</strong> Ni el propietario, ni el inquilino, ni quien escribió el
          código la pueden sacar por fuera de las reglas. El contrato no tiene administrador.
        </li>
        <li>
          <strong>Al terminar, se devuelve según lo que pase:</strong>
          <ul>
            <li>Si el propietario no reclama a tiempo, cualquiera ejecuta la devolución del 100 % al inquilino.</li>
            <li>Si reclama, tiene que dejar la huella de una prueba. Lo que no reclama vuelve en el acto.</li>
            <li>El inquilino acepta (se paga lo reclamado) o disputa. Si calla, el reclamo queda firme.</li>
            <li>En disputa decide el mediador, entre cero y lo reclamado. Si no decide a tiempo, todo vuelve al inquilino.</li>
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
        <li>Necesitás tres cuentas distintas: propietario, inquilino y mediador. Con plazos en minutos, el caso entero se recorre en un rato.</li>
      </ol>
    </section>
  );
}
