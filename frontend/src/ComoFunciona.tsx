import { NOMBRE } from "./marca";

/** Portada: el problema, para quién es y por qué la plata se mueve así. */
export function ComoFunciona() {
  return (
    <section className="portada">
      <h1>El depósito de tu alquiler, guardado en dólares y de vuelta en 15 días</h1>
      <p className="bajada">
        En Costa Rica el depósito de garantía queda en manos del propietario, y la Ley de Arrendamientos (7527) no
        dice en qué plazo se devuelve ni qué se puede descontar. Si no lo devuelven, reclamarlo cuesta más que el
        depósito. {NOMBRE} lo guarda en un contrato de Stellar, en USDC: si nadie reclama a tiempo, cualquiera lo devuelve, y si
        hay un reclamo, se resuelve por conciliación o arbitraje, como prevé la Ley 7727.
      </p>

      <h2>Para quién</h2>
      <p>
        Para quien alquila en dólares en Costa Rica, empezando por extranjeros y nómadas digitales en Escazú, Santa
        Ana y Guanacaste, que no tienen fiador local y no conocen al propietario. Y para el propietario o la
        inmobiliaria que quiere mostrar que el depósito existe y está a salvo. Hay unas 375.000 viviendas alquiladas
        en el país (ENAHO 2026).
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
              y la otra lo acepta con el mismo documento.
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
