# Semana 4: la garantía

Volver al [README](../README.md).

> [!NOTE]
> **Por qué existe:** esta parte del repo es la tarea de la **semana 4 del Pura Vida Bootcamp** (Stellar), consigna "Tu idea, con dinero adentro". Es un ejercicio del curso, en Testnet y con USDC de prueba.

> Un contrato de Stellar guarda el depósito de garantía de un alquiler en USDC: no queda en manos del propietario ni de la inmobiliaria, solo sale por las reglas que firmaron la inmobiliaria y el inquilino y, si nadie reclama a tiempo, cualquiera lo devuelve entero al inquilino.

**[Video de dos minutos](depovuelve.mp4)** y **[presentación](presentacion.pdf)**: el problema, cómo funciona, cómo se cobra y qué falta.

<p align="center"><img src="img/recorrido.gif" alt="Recorrido de un caso entero en la web: crear la garantía, depositar, reclamar con prueba, aceptar y ver todo en Transparencia" width="720" /><br /><sub>Grabado con el diseño anterior de la web. Un caso entero en Testnet: crear, depositar, reclamar con prueba, aceptar y verlo en Transparencia.</sub></p>

**El problema.** Al alquilar, el inquilino deja un depósito de garantía. Mientras dura el contrato
esa plata está en el bolsillo del propietario o en la cuenta de la inmobiliaria: el inquilino no ve
si sigue ahí, y al irse depende de la buena voluntad de quien la tiene. Si no se la devuelven,
reclamar puede costar más tiempo y plata que el depósito. Del otro lado, el propietario quiere poder
cobrar un daño real sin pelear meses, y la inmobiliaria quiere dejar de custodiar plata ajena.

En Costa Rica, la Ley General de Arrendamientos Urbanos y Suburbanos (Ley 7527) dice que las
garantías del contrato responden por el pago de los alquileres y por las demás obligaciones que
nacen de la ley o del contrato, salvo pacto en contrario (art. 59). El tope de una mensualidad de
garantía aparece en el capítulo de reglas especiales para la vivienda de carácter social (art. 92).
Fuente: [texto de la Ley 7527 en Justia Costa Rica](https://costa-rica.justia.com/nacionales/leyes/ley-7527/gdoc)
(copia no oficial; el texto oficial está en el SCIJ de la Procuraduría General de la República).

**Para quién es.** Para las inmobiliarias de Costa Rica que alquilan en dólares: dejarían de custodiar
depósitos ajenos, si hoy lo hacen, y pagarían una tarifa fija por garantía. Para el inquilino, que ve su depósito a salvo
y lo recupera sin depender de nadie, y para el propietario que alquila directo, que hace él de inmobiliaria.

**El caso de ejemplo.** Una inquilina deposita 1.200 USDC. Al terminar el alquiler la inmobiliaria
reclama 300 en tres rubros (renta, agua y daños), cada uno con la huella de su prueba, y en la
misma transacción vuelven 900 a la inquilina. Ella disputa, van a conciliación y el conciliador
registra el acta firmada: 150 para el propietario y los otros 150 de vuelta para ella. Es el caso 1
de [`docs/testnet.md`](testnet.md), con cada transacción.

<p align="center"><img src="img/inicio.png" alt="Portada de DepoVuelve" width="720" /></p>

<p align="center"><img src="img/celular.png" alt="La portada y Transparencia en el celular" width="420" /></p>

## La consigna, punto por punto

| Pide la consigna | Dónde está | Cómo comprobarlo |
| :-- | :-- | :-- |
| **Mecánica 1:** cobrar con `approve` + `transfer_from` | La tarifa en [`crear`](../contracts/garantia/src/lib.rs#L560) y el depósito en [`depositar`](../contracts/garantia/src/lib.rs#L624) | Tests [`deposito_con_approve_y_transfer_from_y_recibos`](../contracts/garantia/src/test.rs#L231) y [`sin_approve_o_con_approve_menor_el_deposito_falla`](../contracts/garantia/src/test.rs#L244) |
| **Mecánica 2:** guardar fondos y pagarlos según tus reglas | El depósito lo maneja solo el contrato, que lo guarda o, si las partes lo eligieron, lo invierte en el vault. Sale solo por [`pagar`](../contracts/garantia/src/lib.rs#L1333) al cerrar | Saldo y totales en la [página de Transparencia](https://jfacundoayala.github.io/depovuelve/#/transparencia) |
| **Mecánica 3:** repartir o devolver según una condición | [`reclamar`](../contracts/garantia/src/lib.rs#L756) devuelve lo no reclamado; [`devolver_sin_reclamo`](../contracts/garantia/src/lib.rs#L742), el acuerdo, el acta y [`laudar`](../contracts/garantia/src/lib.rs#L988) reparten | Tests [`sin_reclamo_a_tiempo_cualquiera_devuelve_el_cien_por_ciento`](../contracts/garantia/src/test.rs#L345), [`lo_no_reclamado_vuelve_en_el_acto_y_el_inquilino_acepta`](../contracts/garantia/src/test.rs#L386) y [`sin_acuerdo_decide_el_arbitro`](../contracts/garantia/src/test.rs#L483) |
| **Mecánica 4:** token propio que solo tu contrato acuña | Recibo rDEPO: [`mint`](../contracts/recibo/src/lib.rs#L78) solo lo llama el contrato de garantías y [`transfer`](../contracts/recibo/src/lib.rs#L126) siempre falla | Tests [`el_recibo_lo_acuna_solo_este_contrato`](../contracts/garantia/src/test.rs#L183) y [`solo_el_admin_acuna_y_nadie_transfiere`](../contracts/recibo/src/lib.rs#L187) |
| Un test en el que alguien sin permiso intenta mover fondos y falla | [`un_intruso_no_puede_mover_la_garantia`](../contracts/garantia/src/test.rs#L775), [`un_intruso_no_puede_sacar_usdc_del_contrato_por_el_token`](../contracts/garantia/src/test.rs#L806), [`un_intruso_no_puede_usar_el_approve_del_inquilino`](../contracts/garantia/src/test.rs#L817) y [`nadie_acuna_recibos_por_fuera_del_contrato`](../contracts/garantia/src/test.rs#L836) | `bash scripts/contratos.sh test`; además, tres intentos rechazados en Testnet en [`docs/testnet.md`](testnet.md) |
| Página de transparencia con el saldo y los movimientos enlazados a Stellar Expert | [Transparencia](https://jfacundoayala.github.io/depovuelve/#/transparencia) ([`Transparencia.tsx`](../frontend/src/pantallas/Transparencia.tsx)): saldo, totales, recibos en circulación y cada movimiento con su enlace "Ver" | Abrirla sin conectar nada; cada fila abre la transacción en Stellar Expert |
| El contrato en Testnet y el frontend en el repositorio | [Contrato en Stellar Expert](https://stellar.expert/explorer/testnet/contract/CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH) y [`frontend/`](../frontend/) | La web publicada lee ese contrato |
| README con el problema, para quién es y por qué el dinero se mueve así | Arriba: "El problema" y "Para quién es"; abajo: "Por qué blockchain" | — |

<p align="center"><img src="img/transparencia.png" alt="Página de Transparencia con el saldo, los totales y los movimientos" width="720" /></p>

## Enlaces

| | |
| :-- | :-- |
| **Demo en vivo** | **[jfacundoayala.github.io/depovuelve](https://jfacundoayala.github.io/depovuelve/)**. Con **Probar sin billetera** se recorre un caso entero sin instalar nada |
| Contrato | [`CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH`](https://stellar.expert/explorer/testnet/contract/CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH) · puente al vault [`CCMOEKM5RRBPPG745N7BIZCZ23D6KJXI4SZUHVRL37ZDOORLUYUEK7IN`](https://stellar.expert/explorer/testnet/contract/CCMOEKM5RRBPPG745N7BIZCZ23D6KJXI4SZUHVRL37ZDOORLUYUEK7IN) · recibo rDEPO [`CCCDHBOUHV2ETQ2TCYTDDSUSCKYBK67ZOHHUXPZFYOFLV5SI6E4TZDR5`](https://stellar.expert/explorer/testnet/contract/CCCDHBOUHV2ETQ2TCYTDDSUSCKYBK67ZOHHUXPZFYOFLV5SI6E4TZDR5) |
| Código verificado | Los tres de arriba figuran **verificados** en Stellar Expert (SEP-55): su `.wasm` lo compiló GitHub Actions desde este repo, con atestación. Ver los [releases v3.0.0](https://github.com/jfacundoayala/depovuelve/releases) |
| Demo en la red | Acta de conciliación: [`d1d3c75d…`](https://stellar.expert/explorer/testnet/tx/d1d3c75da54c1a56105bcebc84eab02d03756c86d2d9fcfa97ef74349fd97f5c) · Laudo: [`2672417a…`](https://stellar.expert/explorer/testnet/tx/2672417aa5350266b9af21181df9e665cbda783b3919f90f960dcc78789d2cfe) · Acuerdo: [`811f55c8…`](https://stellar.expert/explorer/testnet/tx/811f55c85ac8729ab2cfe6dc8c814200467f429a19bc0c81d8296377d19970bc) · Devolución sin reclamo: [`04a28386…`](https://stellar.expert/explorer/testnet/tx/04a28386db137bbe58534a2bb1065ba4bfac22351498aa2932694570b7621c10). Todo en [`docs/testnet.md`](testnet.md) |
| Docs | [Diseño del contrato](diseno.md) · [Plan de negocio](negocio.md) · [Costa Rica](costa-rica.md) · [Competencia](competencia.md) · [Auditoría](auditoria.md) · [Preguntas difíciles](grilling.md) · [Casos en Testnet](testnet.md) |

## Qué hace

1. **Crear.** La inmobiliaria aprueba al contrato por la tarifa (`approve`) y llama a `crear` con propietario, inquilino, conciliador, árbitro, monto, fin, plazos y las huellas del contrato de alquiler y del acta de entrada. El contrato cobra la tarifa con `transfer_from` y la retiene. Antes del depósito, `cancelar` la devuelve.
2. **Depositar.** El inquilino aprueba el monto exacto y llama a `depositar` con los mismos términos, acta de entrada incluida. El contrato cobra con `transfer_from`, le acuña recibos rDEPO que no se transfieren y pasa la tarifa a la tesorería.
3. **Guardar.** Si las partes eligieron invertir (`invertir`, en los términos que firman las dos), el contrato pone la plata en el vault. Si no, la guarda él mismo. Es el único que puede sacarla; no tiene administrador ni `upgrade`. La inmobiliaria puede devolver todo cuando quiera con `liberar`.
   Mientras dura el alquiler, las dos partes pueden cambiar la fecha de fin con sus dos firmas (`proponer_fin` y `aceptar_fin`): antes, como salida anticipada, o después, como prórroga. Una propuesta se da de baja con `cancelar_fin`: la retira quien la hizo o la rechaza la otra parte.
4. **Reclamar o devolver.** Después del fin, `reclamar` pide de 1 a 10 rubros (renta, servicios, daños o limpieza), cada uno con la huella SHA-256 de su prueba, y lo no reclamado vuelve en el acto. Si nadie reclama a tiempo, cualquiera ejecuta `devolver_sin_reclamo` y vuelve el 100 %.
5. **Responder.** El inquilino llama a `aceptar_reclamo` o a `disputar`. Si calla, cualquiera ejecuta `ejecutar_reclamo_firme`. En cualquier momento de la disputa, `proponer_acuerdo` y `aceptar_acuerdo` cierran con un reparto firmado por las dos partes. Una propuesta vale solo en la etapa en que se hizo: al pasar a conciliación, al árbitro o al cerrar, se borra.
6. **Conciliación y árbitro** (Ley 7727). El conciliador registra el acta con `registrar_acta` o certifica que no hubo acuerdo con `sin_acuerdo`; si vence la conciliación, `pasar_a_arbitraje`, y el plazo del árbitro corre desde ese vencimiento aunque nadie mueva la garantía a tiempo; si el caso le llega tarde, igual tiene 7 días desde que le llega (o su plazo entero, si es más corto). El árbitro reparte entre 0 y lo reclamado con `laudar`. Si no decide a tiempo, `liquidar_sin_laudo` devuelve todo al inquilino. Desde el fin, los plazos no pueden sumar más de un año, el de prescripción (art. 120, Ley 7527). En el código, el conciliador se llama `mediador`.
7. **Cobrar lo retenido.** Un pago que no pudo entrar (por ejemplo, sin línea de confianza de USDC) queda a nombre de su dueño y sale con `retirar`, cuando su cuenta vuelve a aceptar USDC. Una cuenta congelada por el emisor solo cobra en ella misma.

```mermaid
flowchart LR
    A([Inmobiliaria]) -- "approve + crear: tarifa" --> C[Contrato]
    I([Inquilino]) -- "approve + depositar" --> C
    C -- "acuña rDEPO" --> I
    C -- "tarifa" --> T([Tesorería])
    A -- "reclamar por rubros" --> C
    C -- "lo no reclamado, en el acto" --> I
    M([Conciliador]) -- "acta" --> C
    R([Árbitro]) -- "laudo" --> C
    C -- "lo reconocido" --> P([Propietario])
    C -- "sin reclamo: 100 %" --> I
```

Lecturas sin firmar: `config`, `obtener`, `acuerdo`, `valor_actual`, `cantidad`, `totales`, `retirable` e `historial`, que muestra las garantías cerradas de cada inquilino e inmobiliaria.

> Desde el 22/12/2026 el código del repo tiene arreglos que todavía no están desplegados: los contratos en Testnet siguen siendo los de la v3.0.0. El detalle está en la [auditoría, sección 14](auditoria.md#14-tercera-auditoría-22122026).

**Resultados:** cuatro casos reales en Testnet, el 21/12/2026: 2.500 USDC depositados, 330 pagados a propietarios (150 por acta, 100 por laudo y 80 por acuerdo) y el resto devuelto a inquilinos, con el 1 % que rindió el vault en los tres que eligieron invertir. El caso 3 eligió que no: se repartieron los mismos 400 que entraron, sin ganar ni perder. El caso 4 terminó antes de lo pactado: la inmobiliaria rechazó una primera fecha y las dos partes firmaron la segunda. Los intentos sin permiso contra la red fueron rechazados. Queda abierta una garantía de 500 USDC, para ver plata guardada en Transparencia. 108 tests de contrato en verde. La revisión de seguridad y de la web está en [`docs/auditoria.md`](auditoria.md).

## Por qué blockchain

| Pregunta | Respuesta |
| :-- | :-- |
| ¿Quién desconfía de quién? | El inquilino desconfía de que vuelva su depósito. El propietario desconfía de poder cobrar un daño real. La inmobiliaria no quiere quedar en el medio custodiando plata ajena |
| ¿Qué evento dispara algo on-chain? | El depósito, un reclamo con prueba, el vencimiento de un plazo, un acuerdo firmado por los dos, el acta del conciliador o el laudo del árbitro |
| ¿Qué pasa si alguien miente o no cumple? | Todo reclamo lleva la huella de una prueba; si vale, lo decide un tercero. Nadie puede llevarse más de lo reclamado. Si la inmobiliaria calla, vuelve el 100 %. Si el inquilino calla, el reclamo queda firme. Si el árbitro no decide, todo vuelve al inquilino |
| ¿Quién paga o cobra, y cuánto? | El inquilino deposita el monto pactado y nunca paga la tarifa. La inmobiliaria paga una tarifa fija (30 USDC en Testnet). El propietario cobra solo lo reconocido por aceptación, acuerdo, acta o laudo |

Sin la cadena, el depósito sigue en manos de una de las partes o de un tercero con sus propias reglas. Con el contrato, nadie tiene la llave, las reglas son públicas y cada estado tiene una salida por defecto: nadie puede trabar la plata quedándose callado.

## Correr

Contratos, con Docker (en Windows, Control de aplicaciones puede bloquear `cargo test` nativo):

```bash
bash scripts/contratos.sh test     # compila los wasm y corre los 136 tests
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

Para probar la web sin billetera, el botón **Probar sin billetera** crea en el navegador las
cuatro cuentas de Testnet (inmobiliaria, inquilino, conciliador y árbitro), les da XLM y USDC de
prueba y deja cambiar de rol con un clic. Con billetera propia, la web activa la cuenta con
Friendbot, agrega la línea de confianza de USDC y enlaza el [faucet de Circle](https://faucet.circle.com/).

## Real vs simulado

| Real | Simulado |
| :-- | :-- |
| Contrato y recibo rDEPO desplegados en Stellar Testnet | El USDC es el de prueba de Circle en Testnet, sin valor |
| Cuatro casos completos con transacciones públicas | Inmobiliaria, inquilino, conciliador y árbitro son cuentas de prueba |
| Tests de intrusos (`mock_auths`) y tres intentos rechazados en la red | Las pruebas de cada rubro y las actas son huellas de archivos de ejemplo |
| Lógica de rendimiento probada en los tests | La bóveda es [`contracts/boveda-prueba`](../contracts/boveda-prueba/src/lib.rs); en Testnet los depósitos van al vault, a través de [`contracts/puente`](../contracts/puente/src/lib.rs), y el rendimiento lo pone su admin |

## Estructura

```
contracts/garantia       contrato de garantías y sus 60 tests
contracts/recibo         token recibo rDEPO (SEP-41, no transferible) y sus 8 tests
contracts/vault          vault con shares y accrue, y sus 17 tests
contracts/inversor       invierte en el vault y lee la posición, y sus 10 tests
contracts/vault-blend    vault que presta en Blend, y sus 27 tests
contracts/puente         invierte los depósitos en el vault, y sus 12 tests
contracts/boveda-prueba  bóveda de rendimiento simulada, solo para tests, y sus 2 tests
frontend/                web (React, Vite, Stellar Wallets Kit) con la sección Transparencia
scripts/                 Docker, despliegue y casos en Testnet
docs/                    diseño, negocio, Costa Rica, competencia, auditoría, preguntas y casos
```

## Límites

- **No conoce la prórroga automática de la ley.** Si el propietario no avisa tres meses antes, el alquiler sigue tres años más (Ley 7527, art. 71). El contrato mira solo la fecha: si nadie firma la nueva con `proponer_fin` y `aceptar_fin`, el depósito vuelve y la vivienda queda sin garantía.
- El arbitraje de un centro cuesta más que un depósito común: desde USD 1.750. Ver el [plan de negocio](negocio.md#5-costos-y-punto-de-equilibrio).
- El inquilino firma los términos, pero no qué cuenta administra la garantía. La web la muestra entera para compararla. Es el hallazgo N-01 de la [auditoría](auditoria.md#13-segunda-auditoría-21122026).
- Los límites conocidos del cambio de fecha y del puente están en la [sección 9 de la auditoría](auditoria.md#9-el-puente-y-el-cambio-de-fecha-20122026).
- Por el redondeo del vault, si no hubo rendimiento la devolución puede ser 0,0000001 USDC menor.
- Solo Testnet. Sin auditoría de una firma externa: hay una revisión propia en [`docs/auditoria.md`](auditoria.md). En mainnet se usaría el USDC de Circle.
- No ajusta el depósito ni cobra el alquiler.
- No guarda datos personales ni documentos: en la cadena solo quedan montos, direcciones y huellas.
- No elige al conciliador ni al árbitro: los acuerdan las partes al firmar el contrato.
- No reemplaza al juez: el acta y el laudo quedan fuera de la cadena y el contrato solo ejecuta su reparto.
- El rendimiento de las garantías en Testnet es simulado, en el vault de la semana 5: el USDC de Circle no tiene un mercado de préstamo en esa red.
- La sección Transparencia junta los eventos del RPC de Soroban, que guarda unos 7 días, con la historia de la API de Stellar Expert. Si esa API no responde, muestra solo los últimos días y lo avisa.
- El encaje legal en Costa Rica (cláusula en el contrato de alquiler, conciliación y arbitraje) necesita el dictamen de un abogado antes de mainnet.

Juan Facundo Ayala ([@jfacundoayala](https://github.com/jfacundoayala)) · Pura Vida Bootcamp, diciembre de 2026.
