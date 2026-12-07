<p align="center"><img src="frontend/public/logo.svg" alt="" width="72" /></p>

# DepoVuelve — la garantía del alquiler en USDC, con reglas de devolución que se cumplen solas

> [!NOTE]
> **Por qué existe:** tarea de la **semana 4 del Pura Vida Bootcamp** (Stellar), consigna "Tu idea, con dinero adentro". Es un ejercicio del curso, en Testnet y con USDC de prueba.

> Un contrato de Stellar guarda el depósito de garantía de un alquiler en USDC: no queda en manos del propietario ni de la inmobiliaria, solo sale por las reglas que firmaron todos y, si nadie reclama a tiempo, vuelve entero al inquilino.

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

**El caso de ejemplo.** Una inquilina deposita 1.200 USDC. Al terminar el alquiler la inmobiliaria
reclama 300 con la huella de su prueba, y en la misma transacción vuelven 900 a la inquilina. Ella
disputa, pasan por mediación y el mediador registra el acta firmada: 150 para el propietario y los
otros 150 de vuelta para ella. Es el caso 1 de [`docs/testnet.md`](docs/testnet.md), con cada
transacción.

**Pura Vida Bootcamp, tarea "Tu idea, con dinero adentro" · Stellar Testnet, con USDC de prueba**

## Links

| | |
| :-- | :-- |
| **Demo en vivo** | **[jfacundoayala.github.io/depovuelve](https://jfacundoayala.github.io/depovuelve/)** |
| Contrato | [`CDKIJEGTDWCPPVT5MQDAUTXELG2B3BTVOYCG3T7D3EQ2VTTJFJXYEWHP`](https://stellar.expert/explorer/testnet/contract/CDKIJEGTDWCPPVT5MQDAUTXELG2B3BTVOYCG3T7D3EQ2VTTJFJXYEWHP) · recibo rDEPO [`CDFDFVHPZMFOYJ23O3R3YFLWFNG3LG3CYCWI6455R3AZ7LHHBMRUSUGP`](https://stellar.expert/explorer/testnet/contract/CDFDFVHPZMFOYJ23O3R3YFLWFNG3LG3CYCWI6455R3AZ7LHHBMRUSUGP) |
| Demo en la red | Acta de mediación: [`534757e1…`](https://stellar.expert/explorer/testnet/tx/534757e1edf90c5e4d83f2ee2db3e51e36f37eeaa9292ec3b036fb6aef8a4033) · Laudo: [`f0656e84…`](https://stellar.expert/explorer/testnet/tx/f0656e84ee984acb9d7c11194d5ccd0272f7ca04df5cdf3445fbbb6d9d52648d) · Acuerdo: [`e3140978…`](https://stellar.expert/explorer/testnet/tx/e3140978c68b8c742d1f99fe56a46aeee3b77e060e1a633b9929a6ddf2aab9db) · Devolución sin reclamo: [`ca93a2b6…`](https://stellar.expert/explorer/testnet/tx/ca93a2b6028bdc01afccdc9d753151c3e6c6c9e21baa421af557d59b2be4fc42). Todo en [`docs/testnet.md`](docs/testnet.md) |
| Docs | [Diseño del contrato](docs/diseno.md) · [Plan de negocio](docs/negocio.md) · [Casos en Testnet](docs/testnet.md) |

## Qué hace

1. **Crear.** La inmobiliaria aprueba al contrato por la tarifa (`approve`) y llama a `crear` con propietario, inquilino, mediador, árbitro, monto, fin, plazos y la huella del contrato de alquiler. El contrato cobra la tarifa con `transfer_from` y la retiene. Antes del depósito, `cancelar` la devuelve.
2. **Depositar.** El inquilino aprueba el monto exacto y llama a `depositar` con los mismos términos. El contrato cobra con `transfer_from`, le acuña recibos rDEPO que no se transfieren y pasa la tarifa a la tesorería.
3. **Guardar.** La plata queda en el contrato, sin administrador ni `upgrade`. La inmobiliaria puede devolver todo cuando quiera con `liberar`.
4. **Reclamar o devolver.** Después del fin, `reclamar` pide un monto con la huella SHA-256 de la prueba y lo no reclamado vuelve en el acto. Si nadie reclama a tiempo, cualquiera ejecuta `devolver_sin_reclamo` y vuelve el 100 %.
5. **Responder.** El inquilino llama a `aceptar_reclamo` o a `disputar`. Si calla, cualquiera ejecuta `ejecutar_reclamo_firme`. En cualquier momento de la disputa, `proponer_acuerdo` y `aceptar_acuerdo` cierran con un reparto firmado por las dos partes.
6. **Mediación y árbitro.** El mediador registra el acta con `registrar_acta` o certifica que no hubo acuerdo con `sin_acuerdo`; si vence la mediación, `pasar_a_arbitraje`. El árbitro reparte entre 0 y lo reclamado con `laudar`. Si no decide a tiempo, `liquidar_sin_laudo` devuelve todo al inquilino.
7. **Cobrar lo retenido.** Un pago que no pudo entrar (por ejemplo, sin línea de confianza de USDC) queda a nombre de su dueño y sale con `retirar`.

Lecturas sin firmar: `config`, `obtener`, `acuerdo`, `valor_actual`, `cantidad`, `totales`, `retirable`.

**Resultados:** cuatro casos reales en Testnet, leídos de la red el 7/12/2026: 2.500 USDC depositados, 2.170 devueltos a inquilinos, 330 pagados a propietarios (150 por acta, 100 por laudo y 80 por acuerdo), 120 de tarifas (4 × 30), saldo final del contrato 0 y 0 recibos en circulación. Tres intentos sin permiso contra la red fueron rechazados. 32 tests de contrato en verde.

## Por qué blockchain

| Pregunta | Respuesta |
| :-- | :-- |
| ¿Quién desconfía de quién? | El inquilino desconfía de que vuelva su depósito. El propietario desconfía de poder cobrar un daño real. La inmobiliaria no quiere quedar en el medio custodiando plata ajena |
| ¿Qué evento dispara algo on-chain? | El depósito, un reclamo con prueba, el vencimiento de un plazo, un acuerdo firmado por los dos, el acta del mediador o el laudo del árbitro |
| ¿Qué pasa si alguien miente o no cumple? | Un reclamo sin prueba no existe, y nadie puede llevarse más de lo reclamado. Si la inmobiliaria calla, vuelve el 100 %. Si el inquilino calla, el reclamo queda firme. Si el árbitro no decide, todo vuelve al inquilino |
| ¿Quién paga o cobra, y cuánto? | El inquilino deposita el monto pactado y nunca paga la tarifa. La inmobiliaria paga una tarifa fija (30 USDC en Testnet). El propietario cobra solo lo reconocido por aceptación, acuerdo, acta o laudo |

Sin la cadena, el depósito sigue en manos de una de las partes o de un tercero con sus propias reglas. Con el contrato, nadie tiene la llave, las reglas son públicas y cada estado tiene una salida por defecto: nadie puede trabar la plata quedándose callado.

## Correr

Contratos, con Docker (en Windows, Control de aplicaciones puede bloquear `cargo test` nativo):

```bash
bash scripts/contratos.sh test     # compila los wasm y corre los 32 tests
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

Para probar la web hacen falta cuatro cuentas de Testnet: inmobiliaria (puede ser el propietario),
inquilino, mediador y árbitro. La web activa la cuenta con Friendbot, agrega la línea de confianza
de USDC y enlaza el [faucet de Circle](https://faucet.circle.com/) para conseguir USDC de prueba.

## Real vs simulado

| Real | Simulado |
| :-- | :-- |
| Contrato y recibo rDEPO desplegados en Stellar Testnet | El USDC es el de prueba de Circle en Testnet, sin valor |
| Cuatro casos completos con transacciones públicas | Inmobiliaria, inquilino, mediador y árbitro son cuentas de prueba |
| Tests de intrusos (`mock_auths`) y tres intentos rechazados en la red | Las pruebas de cada reclamo y las actas son huellas de archivos de ejemplo |
| Lógica de rendimiento probada en los tests | La bóveda es [`contracts/boveda-prueba`](contracts/boveda-prueba/src/lib.rs); en Testnet se despliega sin bóveda |

## Estructura

```
contracts/garantia       contrato de garantías y sus 31 tests
contracts/recibo         token recibo rDEPO (SEP-41, no transferible) y su test
contracts/boveda-prueba  bóveda de rendimiento simulada, solo para tests
frontend/                web (React, Vite, Stellar Wallets Kit) con la sección Transparencia
scripts/                 Docker, despliegue y casos en Testnet
docs/                    diseño del contrato, plan de negocio y casos en Testnet
```

## Límites

- Solo Testnet. Sin auditoría externa. En mainnet se usaría el USDC de Circle.
- No ajusta el depósito ni cobra el alquiler.
- No guarda datos personales ni documentos: en la cadena solo quedan montos, direcciones y huellas.
- No elige al mediador ni al árbitro: los acuerdan las partes al firmar el contrato.
- No reemplaza al juez: el acta y el laudo quedan fuera de la cadena y el contrato solo ejecuta su reparto.
- No hay rendimiento en Testnet: el USDC de Circle no tiene un mercado de préstamo en esa red.
- La sección Transparencia lee los eventos del RPC de Soroban, que guarda unos 7 días. Lo anterior se ve en Stellar Expert.
- El encaje legal en Costa Rica (cláusula en el contrato de alquiler, mediación y arbitraje) necesita el dictamen de un abogado antes de mainnet.

Juan Facundo Ayala ([@jfacundoayala](https://github.com/jfacundoayala)) · Pura Vida Bootcamp, diciembre de 2026.
