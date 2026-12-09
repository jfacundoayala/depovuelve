# Auditoría de DepoVuelve (7/12/2026)

Una revisión propia, no una auditoría de una firma. Juntamos cuatro miradas: Stellar Raven, una
revisión de seguridad con las guías de Stellar y OpenZeppelin, Lighthouse (Google) y la guía de
performance de Cloudflare. Lo que se corrigió está en el código, en los tests y en el contrato de
Testnet [`CCPK…Q4OV`](https://stellar.expert/explorer/testnet/contract/CCPKXPUXPQ5774Z6JI3XRQADDLUPYAFPA6QQZDMYAJIXCBEWSN37Q4OV),
desplegado el 7/12/2026 con los cuatro casos de nuevo (`docs/testnet.md`).

## 1. Stellar Raven: lo que encontraron en escrows parecidos

Buscamos en el corpus de auditorías e incidentes de Stellar Raven (Stellar Security Portal). El
caso más cercano es la auditoría de Runtime Verification al escrow de Trustless Work, entregada el
7/11/2025 ([informe](https://stellarsecurityportal.com/report/64)). Sus hallazgos, contra nuestro
contrato:

| Hallazgo en Trustless Work | En DepoVuelve |
| :-- | :-- |
| A01 (alta): quien resuelve la disputa puede pasar otra dirección para cobrar la tarifa | No aplica: la tesorería es fija desde el constructor y no es un parámetro |
| A02 (alta): no hay tope a las tarifas | Hay tope: `MAX_TARIFA`, 1.000 USDC, controlado en el constructor |
| A06 (alta): montos `i128` sin chequeo de signo | Cada monto se controla: `monto > 0` al crear, rubros `> 0`, repartos entre 0 y lo reclamado |
| B09 (info): no maneja el archivo del almacenamiento | Cada escritura extiende el TTL al máximo y `extender` y `extender_historial` son públicas |
| B10 (info): se puede saltear una fase | Cada función exige su estado (`exigir`) y hay tests para cada plazo antes y después |

Otros temas que aparecen seguido en el corpus y revisamos: TTL de claves de configuración
(Peridot, Halborn), vectores sin límite (GrantPicks y Phoenix, Veridise) y confiar en lo que
devuelve un contrato externo (Templar, Halborn). Este último aplicaba a la bóveda: ver M3.

## 2. Revisión de seguridad del contrato

Checklist: `security.md` de las skills oficiales de Stellar y la guía de OpenZeppelin para Stellar.
Sin bóveda, que es como está desplegado, no encontramos forma de robar ni de trabar fondos.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Alta | **H1.** Con bóveda, todo el capital vive en ella: si se pausa o se queda sin liquidez, ninguna salida funciona, y su admin podría llevarse todo | Documentado. Testnet y mainnet van **sin bóveda** hasta tener un adaptador sin admin y una salida que no se trabe |
| Media | **M1.** `retirar(cuenta, destino)` dejaba que una cuenta congelada por el emisor cobrara en otra cuenta | **Corregido:** si `destino` no es la cuenta, el contrato exige que esté autorizada (`CuentaCongelada`) |
| Media | **M2.** El propietario no firma al crear, así que cualquiera podía sumarle reclamos y disputas a su historial | **Corregido:** el historial anota solo a las cuentas que firman, inquilino y administradora |
| Media | **M3.** El contrato creía lo que la bóveda decía que pagaba, y aceptaba un depósito por 0 cuotas | **Corregido:** exige cuotas > 0 (`BovedaInvalida`) y usa el USDC que llegó de verdad |
| Baja | **B1.** Un retiro parcial podía pedir 0 cuotas y hacer fallar `reclamar` | **Corregido:** redondea hacia arriba, con tope en las cuotas que hay |
| Baja | **B2.** Uno puede fabricarse historial con garantías mínimas entre cuentas propias | Abierto: el historial se lee con cuidado (ver grilling, pregunta 59) |
| Baja | **B3.** Un rol podía ser el propio contrato, el recibo o la bóveda, y esa plata quedaba trabada | **Corregido:** `validar` lo rechaza (`CuentaInvalida`) |
| Baja | **B4.** La misma prueba podía sostener dos rubros | **Corregido:** `RubrosInvalidos` |
| Info | El tope de un año para toda la disputa (art. 120, Ley 7527) solo lo controlaba la web | **Corregido:** `validar` rechaza plazos que sumen más de un año |
| Info | Conciliador y árbitro deciden solos; no hay upgrade ni pausa; la TTL del wasm hay que vigilarla; si Circle congela el contrato, todo pago queda retenido | Decisiones de diseño, documentadas |

Lo que está bien: autorización de cada rol, bordes de cada plazo, aritmética con chequeo,
conservación de fondos, que ningún pago trabe un cierre, constructor, y que el recibo solo lo acuña
el contrato y no se transfiere.

Verificación: `bash scripts/contratos.sh test` da 38 tests de garantía y 1 del recibo, todos
pasan, y `cargo clippy --all-targets -- -D warnings` no da advertencias.

## 3. Lighthouse (Google)

Lighthouse 12 sobre el build de producción, en celular y escritorio.

| Página | Antes | Después |
| :-- | :-- | :-- |
| Inicio, celular | Perf 92 · Acc 100 · BP 100 · SEO 92 | Perf 93 · Acc 100 · BP 100 · SEO 100 |
| Inicio, escritorio | 100 · 100 · 100 · 92 | 100 · 100 · 100 · 100 |
| Transparencia, celular | 90 · 94 · 100 · 92 | 90 · 100 · 100 · 100 |
| Transparencia, escritorio | **77** · 94 · 100 · 92 (CLS 0,65) | 100 · 100 · 100 · 100 (CLS 0,04) |

Qué se arregló:

- **El salto al cargar la tabla.** Aparecía la barra de scroll y movía toda la página; además el
  pie bajaba. Se reserva el lugar de la barra (`scrollbar-gutter`) y el pie queda fuera de la
  primera pantalla.
- **Contraste.** El verde de "las cuentas cierran" y de los montos que entran no llegaba a
  4,5:1. Ahora usa un verde más oscuro.
- **La tabla tenía una columna sin encabezado.** Ahora tiene un encabezado para lectores de
  pantalla.
- **Faltaba `robots.txt`.**

## 4. Guía de performance de Cloudflare

| Métrica (Transparencia) | Celular | Escritorio | Umbral bueno |
| :-- | :-- | :-- | :-- |
| LCP | 3,2 s | 0,6 s | < 2,5 s |
| CLS | 0,01 | 0,04 | < 0,1 |
| TBT | 0 ms | 0 ms | < 200 ms |

- **RPC.** La página hace unos 20 pedidos chicos al RPC de Soroban. Se agregó `preconnect`, que
  ahorra unos 80 ms en celular.
- **El costo es el bundle.** Pesa 296 KiB transferidos y el JS principal tiene 208 KiB
  comprimido. Lighthouse estima que 156 KiB no se usan al cargar. Lo más pesado es el kit de
  wallets.
- **Próximo paso, no hecho todavía:** cargar el kit de wallets recién cuando alguien toca
  "Conectar". Es lo que más bajaría el LCP en celular.
- **CSS.** Es uno solo y chico (6 KB), así que lo que bloquea el render es poco.
- **Caché.** GitHub Pages sirve los assets con hash y caché corta. Con Cloudflare Pages se podría
  usar caché larga e inmutable.

## 5. Segunda opinión: Gemini y ChatGPT

Los modelos gratis no recibieron el código: el filtro del servidor lo frenó porque encontró algo
parecido a una clave, y no lo forzamos. Para pedir una segunda opinión, pegá esto en
gemini.google.com o chatgpt.com junto con `contracts/garantia/src/lib.rs`:

```text
Sos auditor de contratos Soroban (Stellar, Rust, soroban-sdk 28). Te paso un contrato que guarda
garantías de alquiler en USDC: crear (tarifa por approve + transfer_from), depositar, reclamar
por rubros con huella de prueba, disputar, conciliación (acta), arbitraje (laudo), acuerdo entre
partes, devolución sin reclamo pasado el plazo, retirar pagos retenidos, historial público y una
bóveda opcional. Buscá vulnerabilidades reales: autorización, transiciones de estado, bordes de
plazos con timestamps, fondos trabados, aritmética y signos, confianza en la bóveda externa, TTL
del almacenamiento y DoS. Para cada hallazgo: severidad, función, escenario paso a paso y
arreglo. Citá el nombre exacto de la función. No inventes: si no encontrás nada grave, decilo.
Ya revisamos estos temas, no los repitas salvo que veas algo nuevo: [pegar la tabla de la
sección 2 de docs/auditoria.md].
```
