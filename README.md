<p align="center"><img src="frontend/public/logo.svg" alt="" width="72" /></p>

# DepoVuelve

**El depósito de garantía del alquiler en Costa Rica, guardado en dólares y de vuelta en 15 días.**

Un contrato de Stellar guarda el depósito de un alquiler en USDC. La plata no queda en manos del
propietario ni de la inmobiliaria: queda en el contrato y solo sale por las reglas que firmaron
todos. Si nadie reclama a tiempo, cualquiera la devuelve al inquilino, sin pedir permiso. Si hay un reclamo, se resuelve por
conciliación o arbitraje, las vías que prevé la Ley 7727.

Tarea "Tu idea, con dinero adentro" del Pura Vida Bootcamp · Stellar Testnet · USDC de prueba.

| | |
| :-- | :-- |
| Web | [jfacundoayala.github.io/depovuelve](https://jfacundoayala.github.io/depovuelve/) |
| Contrato en Testnet | [`CBWC…NWQT`](https://stellar.expert/explorer/testnet/contract/CBWCONQYGJMDOY37UVD35TSVO4XSZJTYL6OERKBVWGO5D5GY6TC7NWQT) · recibo rDEPO [`CB63…FAUW`](https://stellar.expert/explorer/testnet/contract/CB63TY7W6LQ55JSSUNIPKBK4OHGQ5F5OS3LMR3L4C53FLXZQY2YFFAUW) |
| Probarlo sin billetera | En la web, **Probar sin billetera** crea cuatro cuentas de Testnet en tu navegador, con XLM y USDC de prueba, y cambiás de rol con un clic |
| Casos reales en la red | [`docs/testnet.md`](docs/testnet.md) |
| Investigación de Costa Rica | [`docs/costa-rica.md`](docs/costa-rica.md): ley, datos, soluciones que existen y fuentes |
| Competencia | [`docs/competencia.md`](docs/competencia.md): Trustless Work, SafeTrust, BeTrusty y otros, y qué tomamos de Fidedigno |
| Diseño del contrato | [`docs/diseno-v2.md`](docs/diseno-v2.md) |

## El problema

En Costa Rica, el depósito de garantía del alquiler queda en el bolsillo del propietario hasta
que el contrato termina. La Ley General de Arrendamientos Urbanos y Suburbanos (7527) dice que
las garantías responden por los alquileres y las demás obligaciones (art. 59), pero **no dice en
qué plazo se devuelve el depósito ni qué se puede descontar**. Los expertos hablan de un "plazo
razonable", y el depósito "suele ser motivo de conflicto"
([La Nación, 27/10/2025](https://www.nacion.com/el-explicador/deposito-de-alquiler-en-costa-rica-cuando-deben/FNXKUEFUTZF7LES6GNZDAINDYI/story/)).

El problema es tan conocido que el **expediente 25.288** propone agregar a la ley un tope de un
mes, la devolución en 15 días naturales y que retener el depósito sin motivo sea retención
indebida ([Delfino, 12/11/2025](https://delfino.cr/2025/11/fraccion-del-fa-presenta-proyecto-para-asegurar-devolucion-del-deposito-de-alquiler)).

Si el propietario no devuelve, al inquilino le queda negociar, ir a conciliación o iniciar un
proceso sumario con abogado, que puede costar más que el depósito. Y tiene **un año** para
reclamar: después, la acción prescribe (art. 120). Del otro lado, el propietario quiere poder
cobrar un daño real sin pelear meses.

| Hoy | Qué falta |
| :-- | :-- |
| Depósito en efectivo o transferencia al propietario | Nadie ve dónde está la plata, y devolverla depende de él |
| Fiador con propiedad | Los extranjeros y los migrantes no lo tienen |
| Seguro de hogar del INS | Cubre daños a la vivienda, no el depósito |
| Seguro de garantía de alquiler (existe en México y Argentina) | No encontramos ninguno en Costa Rica |

La investigación completa, con fuentes, está en [`docs/costa-rica.md`](docs/costa-rica.md).

## Para quién es

Hay **374.709 viviendas alquiladas** en Costa Rica, el 19,3 % del total, donde viven más de un
millón de personas ([CRHoy, 29/10/2026](https://crhoy.com/economia/viviendas-pagadas-y-en-alquiler-aumentaron-en-costa-rica-en-2026/), con datos de la ENAHO).

**Empezamos por quien alquila en dólares**: extranjeros, nómadas digitales y profesionales en
Escazú, Santa Ana y Guanacaste. No tienen fiador local, no conocen al propietario y ya pagan en
dólares, así que USDC no les cambia la moneda. La ley permite pactar el alquiler en dólares, que
queda fijo todo el contrato y se puede pagar en colones al tipo de venta del BCCR (Ley 7527,
arts. 57 y 67). La web muestra cada monto en colones.

**Quién paga:** la inmobiliaria o el propietario, con una tarifa fija por garantía que el
inquilino nunca paga. Para ellos, DepoVuelve es una forma de mostrar que el depósito existe y
está a salvo. Que paguen por eso todavía hay que validarlo con conversaciones reales.

**Usuarios:** el inquilino, que deposita y ve su plata todo el tiempo; el propietario, que cobra
lo que se le debe con prueba; un conciliador y un árbitro, que solo aparecen si hay disputa.

No es para alquileres en colones con reajuste anual, ni para cobrar el alquiler mes a mes.

### En qué se diferencia

Ya hay proyectos de depósitos en escrow sobre Stellar: Caushun (Nigeria, construido con
[Trustless Work](https://www.trustlesswork.com/)) y prototipos como Deposhield. Ninguno sigue la
ley ni las instituciones de Costa Rica. DepoVuelve trae por defecto la devolución en 15 días, la
conciliación de la Ley 7727 (por ejemplo, en una Casa de Justicia, que es gratuita), el árbitro
con laudo inapelable y el cierre de toda disputa antes del año de prescripción. Trustless Work,
el escrow que se enseñó en el bootcamp, es el camino natural para ofrecer DepoVuelve a
plataformas que ya lo usan.

## Cómo funciona

```mermaid
flowchart LR
    A([Inmobiliaria]) -- "1 approve + crear: paga la tarifa" --> C[Contrato]
    I([Inquilino]) -- "2 approve + depositar" --> C
    C -- "recibos rDEPO" --> I
    C -- "tarifa" --> T([Tesorería])
    C -- "sin reclamo: 100 %" --> I
    A -- "3 reclamar con prueba" --> C
    C -- "lo no reclamado, en el acto" --> I
    I -- "4 aceptar, disputar o acordar" --> C
    M([Conciliador]) -- "5 acta de acuerdo o sin acuerdo" --> C
    R([Árbitro]) -- "6 laudo entre 0 y lo reclamado" --> C
    C -- "lo reconocido" --> P([Propietario])
```

Estados: `Creada → Activa → Reclamada → EnMediacion → EnArbitraje → Cerrada` (o `Cancelada`
antes del depósito). En el código la conciliación se llama `mediacion` y el conciliador, `mediador`. El diagrama de estados completo está en [`docs/diseno-v2.md`](docs/diseno-v2.md).

| Acción | Quién firma | Qué hace |
| :-- | :-- | :-- |
| `approve` + `crear(administra, términos)` | Inmobiliaria | Fija propietario, inquilino, conciliador, árbitro, monto, fin, plazos y las huellas del contrato y del acta de entrada. Cobra la tarifa, que queda retenida |
| `cancelar(id)` | Inmobiliaria | Antes del depósito. La tarifa vuelve |
| `approve` + `depositar(id, términos)` | Inquilino | Firma los mismos términos, acta de entrada incluida. El contrato cobra el monto con `transfer_from`, le acuña recibos y pasa la tarifa a la tesorería |
| `liberar(id)` | Inmobiliaria | Devuelve todo al inquilino, cuando quiera |
| `reclamar(id, rubros)` | Inmobiliaria | Después del fin y dentro del plazo, de 1 a 10 rubros (renta impaga, servicios, daños o limpieza), cada uno con la huella de su prueba. Lo no reclamado vuelve en el acto |
| `devolver_sin_reclamo(id)` | Cualquiera | Si nadie reclamó a tiempo, devuelve el 100 % al inquilino |
| `aceptar_reclamo(id)` / `disputar(id)` | Inquilino | Paga lo reclamado o abre la conciliación |
| `ejecutar_reclamo_firme(id)` | Cualquiera | Si el inquilino no respondió a tiempo, paga el reclamo |
| `proponer_acuerdo` / `aceptar_acuerdo` | Las partes | Una propone un reparto con la huella del acuerdo firmado; la otra lo acepta con los mismos valores. Vale en cualquier momento de la disputa |
| `registrar_acta(id, al_propietario, huella)` | Conciliador | Registra el reparto del acta de conciliación que las partes firmaron ante él |
| `sin_acuerdo(id, huella)` | Conciliador | Certifica que no hubo acuerdo: pasa al árbitro |
| `pasar_a_arbitraje(id)` | Cualquiera | Si la conciliación venció sin acta |
| `laudar(id, al_propietario, huella)` | Árbitro | Reparte lo reclamado: entre 0 y el total al propietario, el resto al inquilino |
| `historial(cuenta)` | Lectura pública | Garantías cerradas de la cuenta como inquilino y como inmobiliaria (las cuentas que firman; el propietario no firma, así que no se le anota nada), cuántas volvieron completas, cuántas tuvieron reclamo y cuántas disputa |
| `liquidar_sin_laudo(id)` | Cualquiera | Si el árbitro no decidió a tiempo, todo vuelve al inquilino |
| `retirar(cuenta, destino)` | Dueño del pago | Cobra un pago que no pudo entrar (por ejemplo, sin línea de confianza de USDC) |

Lecturas sin firmar: `config`, `obtener`, `acuerdo`, `valor_actual`, `cantidad`, `totales`,
`retirable`.

## Por qué el dinero se mueve así

| Regla | Por qué |
| :-- | :-- |
| **Todo cobro es `approve` + `transfer_from`** | Quien paga autoriza un monto exacto y el contrato lo cobra en el mismo paso en que registra la garantía. Nunca hay plata "mandada" sin una garantía detrás, y el contrato no puede cobrar más de lo aprobado |
| **La plata queda en el contrato, sin administrador** | Nadie la puede sacar por fuera de las reglas: ni el propietario, ni la inmobiliaria, ni nosotros. El contrato no tiene `admin` ni `upgrade`, y su configuración (token, tesorería, tarifa) se fija al desplegar |
| **La tarifa la paga la inmobiliaria y queda retenida hasta el depósito** | El inquilino nunca paga por el servicio. Si la garantía no llega a depositarse, la inmobiliaria recupera la tarifa |
| **El inquilino recibe recibos que no se transfieren** | Es su comprobante en la wallet: ve cuánto tiene depositado sin entrar a ninguna web. No se puede vender ni prestar, y el total en circulación es igual a lo guardado |
| **Sin reclamo a tiempo, vuelve el 100 %** | El caso normal (no hay daños) no depende de que alguien quiera devolver. Cualquiera ejecuta la devolución. En la web, el plazo por defecto es de 15 días, como propone el expediente 25.288 |
| **El reclamo va por rubro, cada uno con su prueba, y lo no reclamado vuelve en el acto** | El abuso más común en Costa Rica es cobrar el desgaste normal o recibos ya pagados, porque el art. 59 de la Ley 7527 habla de "todas las demás obligaciones". El contrato solo acepta renta impaga, servicios, daños y limpieza, cada uno con la huella SHA-256 de su prueba. La inmobiliaria no puede retener todo para negociar |
| **Acta de entrada firmada por las dos partes** | Sin el estado inicial no se puede probar un daño. La huella del acta queda en los términos y el inquilino la firma al depositar: los daños y la limpieza se miden contra ella |
| **Historial público, sin datos personales** | El inquilino extranjero no tiene fiador local. Un historial de garantías devueltas completas le sirve en el próximo alquiler, y el de la inmobiliaria muestra cuántas veces reclamó |
| **Si el inquilino calla, el reclamo queda firme** | El inquilino no puede trabar el pago con solo no responder |
| **Primero acuerdo y conciliación, después árbitro** | Sigue la Ley 7727 de resolución alterna de conflictos: el acuerdo de conciliación tiene "autoridad y eficacia de cosa juzgada" (art. 9) y el laudo es "definitivo, vinculante" e inapelable salvo revisión (art. 58). El conciliador no decide: registra el acta o certifica que no hubo acuerdo |
| **Toda disputa cierra antes de un año** | Las acciones del alquiler prescriben en un año (art. 120, Ley 7527). La web no deja crear una garantía cuyas etapas de disputa sumen más |
| **USDC, con el equivalente en colones** | La ley permite pactar en dólares (art. 57) y en Stellar no hay una ancla de colones activa. La web muestra el monto en colones al tipo de venta del BCCR o, si no lo puede leer, una referencia aproximada |
| **Nadie decide más de lo reclamado** | Ni el acuerdo, ni el acta, ni el laudo pueden darle al propietario más de lo que reclamó con prueba. Si el árbitro no decide a tiempo, todo vuelve al inquilino, que es quien puso la plata |
| **El rendimiento es del inquilino, y también el riesgo** | Si lo guardado rinde en una bóveda, el interés es de quien puso la plata. Si la bóveda pierde, el propietario cobra primero lo reconocido y la pérdida la absorbe el inquilino, que eligió la garantía con rendimiento |
| **Un pago que no entra queda para retirar** | Si una cuenta borra su línea de confianza, la transferencia fallaría y trabaría el cierre. En cambio el monto queda a su nombre y lo cobra con `retirar` |

Cada estado tiene una salida por defecto: **nadie puede trabar la plata quedándose callado.**

### Mecánicas de la consigna

Usa las cuatro:

| Mecánica | Dónde |
| :-- | :-- |
| Cobrar con `approve` + `transfer_from` | `crear` (tarifa) y `depositar` (garantía) en [`contracts/garantia/src/lib.rs`](contracts/garantia/src/lib.rs); "1. Aprobar / 2. Crear" y "1. Aprobar / 2. Depositar" en la web |
| Guardar fondos y pagarlos según reglas | El saldo de cada garantía queda en el contrato hasta `liberar`, `reclamar`, `aceptar_reclamo`, un acuerdo, un acta o un laudo |
| Repartir o devolver según una condición | `devolver_sin_reclamo`, `ejecutar_reclamo_firme`, `pasar_a_arbitraje` y `liquidar_sin_laudo` dependen de que venza un plazo; el acuerdo, el acta y el laudo reparten |
| Token propio que solo el contrato acuña | El recibo rDEPO de [`contracts/recibo`](contracts/recibo/src/lib.rs): lo despliega el constructor con el contrato de garantías como único admin |

### Rendimiento en Testnet

El contrato acepta una bóveda de rendimiento opcional (en mainnet, un adaptador a un mercado como
Blend). En Testnet se despliega **sin bóveda**: el USDC de Circle no tiene un mercado de préstamo
en esta red, y el USDC de los mercados de prueba es otro token. La lógica se prueba con
[`contracts/boveda-prueba`](contracts/boveda-prueba/src/lib.rs), que simula interés y pérdidas
en los tests.

## Seguridad: intentos sin permiso

Los tests firman cada llamada solo con la cuenta del intruso (`mock_auths`) y comprueban que
falla y que no se movió ni un centavo ([`contracts/garantia/src/test.rs`](contracts/garantia/src/test.rs)):

- `un_intruso_no_puede_mover_la_garantia`: un tercero intenta `liberar` y `reclamar` en nombre de
  la inmobiliaria. Falla, y con la firma correcta la misma llamada sí funciona.
- `un_intruso_no_puede_sacar_usdc_del_contrato_por_el_token`: pide al token USDC un `transfer`
  desde el contrato a su cuenta.
- `un_intruso_no_puede_usar_el_approve_del_inquilino`: intenta `transfer_from` con el permiso que
  el inquilino le dio al contrato, y `depositar` en nombre del inquilino.
- `nadie_acuna_recibos_por_fuera_del_contrato`: intenta acuñar recibos directo en el token.
- `ni_el_propietario_ni_el_mediador_hacen_de_arbitro` (el conciliador), `nadie_acepta_un_acuerdo_en_nombre_del_inquilino`
  y `nadie_retira_lo_retenido_de_otro`.

En Testnet, [`scripts/testnet.sh`](scripts/testnet.sh) repite tres intentos contra la red (el
inquilino transfiere su recibo, el conciliador libera una garantía, el propietario lauda en su
favor) y anota que fueron rechazados en [`docs/testnet.md`](docs/testnet.md).

En total hay 39 tests de contrato: tarifa retenida y devuelta, depósito sin `approve` o con
`approve` menor, términos o acta de entrada cambiados, cada plazo antes y después de vencer,
rubros sin monto, sin prueba o de más, acuerdo, acta, laudo, historial, rendimiento y pérdida,
pagos retenidos, una cuenta congelada que no puede cobrar en otra, roles que no pueden ser el
propio contrato, el tope de un año para toda la disputa, pruebas repetidas, eventos, y que el
recibo siempre cuadra con lo guardado. La auditoría y lo que se corrigió están en
[`docs/auditoria.md`](docs/auditoria.md).

## Transparencia

La sección **Transparencia** de la web muestra, sin conectar ninguna wallet:

- el saldo de USDC del contrato, leído del token;
- los totales que lleva el contrato (depositado, devuelto a inquilinos, pagado a propietarios,
  tarifas cobradas y rendimiento) y si las cuentas cierran con el saldo;
- los recibos en circulación, que tienen que ser iguales a lo guardado;
- cada movimiento (tarifas, depósitos, pagos, retiros, reclamos, acuerdos y cierres) con su link
  a Stellar Expert.

Los movimientos salen de los eventos del contrato, leídos del RPC de Soroban, que guarda unos
7 días. La API de Stellar Expert tiene la historia completa pero rechaza los pedidos que vienen
de una página web, así que la web enlaza su explorador para ver todo lo anterior.

En la cadena solo quedan montos, direcciones y huellas. Nunca nombres, DNI ni los archivos.

## Correr

Contratos, con Docker (en Windows, Control de aplicaciones puede bloquear `cargo test` nativo):

```bash
bash scripts/contratos.sh test     # compila los wasm y corre los 39 tests
bash scripts/contratos.sh build    # deja los wasm optimizados en wasm/
```

Despliegue y casos en Testnet, con el [CLI de Stellar](https://developers.stellar.org/docs/tools/cli):

```bash
bash scripts/testnet.sh cuentas      # cuentas de prueba, línea de confianza y USDC por el DEX
bash scripts/testnet.sh desplegar    # sube el recibo y el contrato; escribe frontend/src/contrato.json
bash scripts/testnet.sh casos        # cuatro casos reales; anota cada transacción en docs/testnet.md
```

Web, con Node.js 22:

```bash
cd frontend
npm install
npm run dev
npm test
```

Para probar la web hacen falta cuatro cuentas de Testnet: inmobiliaria (puede ser el
propietario), inquilino, conciliador y árbitro. Lo más rápido es **Probar sin billetera**: la web
crea las cuatro en tu navegador (las claves quedan solo ahí), las activa con Friendbot, les
agrega la línea de confianza de USDC y les compra USDC de prueba con XLM en el DEX de Testnet.
En "Crear", un botón completa las cuentas y los documentos de ejemplo. Con una wallet propia, la
web activa la cuenta, agrega la línea de confianza y enlaza el
[faucet de Circle](https://faucet.circle.com/). Con plazos en minutos, un caso entero se recorre
en un rato.

## Qué no hace

- No cobra el alquiler ni maneja alquileres en colones con reajuste.
- No guarda datos personales ni documentos: solo sus huellas.
- No elige al conciliador ni al árbitro: los acuerdan las partes al firmar el contrato.
- No reemplaza al juez: el inquilino puede ir igual a la vía judicial.
- No convierte colones a USDC. Eso lo hace un proveedor inscrito ante la SUGEF, como exige desde
  el 19/9/2026 la Ley 10961 a los proveedores de activos virtuales.
- El USDC no es moneda de curso legal en Costa Rica: según el BCCR, usar cripto es "bajo su
  propio riesgo". En Testnet no tiene valor.

## Stack

Soroban (`soroban-sdk` 28) · USDC de Circle vía su Stellar Asset Contract · token recibo
SEP-41 propio · React + Vite · Stellar Wallets Kit · Soroban RPC y Horizon · Stellar Expert ·
tipo de cambio del BCCR (Ministerio de Hacienda) con una referencia pública de respaldo.

Facundo Ayala · Pura Vida Bootcamp, diciembre de 2026.
