# Auditoría de DepoVuelve (7/12/2026)

Una revisión propia, no una auditoría de una firma. Juntamos cuatro miradas: Stellar Raven, una
revisión de seguridad con las guías de Stellar y OpenZeppelin, Lighthouse (Google) y la guía de
performance de Cloudflare. Lo que se corrigió está en el código, en los tests y en el contrato de
Testnet [`CCPK…Q4OV`](https://stellar.expert/explorer/testnet/contract/CCPKXPUXPQ5774Z6JI3XRQADDLUPYAFPA6QQZDMYAJIXCBEWSN37Q4OV),
desplegado el 7/12/2026 con los cuatro casos de nuevo (`docs/testnet-2026-12-09.md`).

> El contrato actual es otro: [`CAQC…DFUJ`](https://stellar.expert/explorer/testnet/contract/CAQCRSO3ZLLW5V6VQ3LSAJ2ZFBC5ORFLE6KN6KZZPC7OTVUIYVTRDFUJ),
> del 22/12/2026, compilado en el release v3.1.0. Invierte los depósitos de quienes lo eligen y trae los arreglos de la
> [sección 9](#9-el-puente-y-el-cambio-de-fecha-20122026). Las secciones 1 a 8 quedan como se escribieron en su fecha, con dos
> cambios: se quitó la 5, que no tenía resultados, y los códigos repetidos ahora son únicos (V-08 y V-09 en la sección 8,
> BL-01 a BL-05 en la 11).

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
| B09 (info): no maneja el archivo del almacenamiento | Cada escritura renueva el TTL al máximo si le quedan menos de 30 días, y `extender` y `extender_historial`, que hacen lo mismo, son públicas |
| B10 (info): se puede saltear una fase | Cada función exige su estado (`exigir`) y hay tests para cada plazo antes y después |

Otros temas que aparecen seguido en el corpus y revisamos: TTL de claves de configuración
(Peridot, Halborn), vectores sin límite (GrantPicks y Phoenix, Veridise) y confiar en lo que
devuelve un contrato externo (Templar, Halborn). Este último aplicaba a la bóveda: ver M3.

## 2. Revisión de seguridad del contrato

Checklist: `security.md` de las skills oficiales de Stellar y la guía de OpenZeppelin para Stellar.
Sin bóveda, que es como estaba desplegado ese día, no encontramos forma de robar ni de trabar fondos.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Alta | **H1.** Con bóveda, todo el capital vive en ella: si se pausa o se queda sin liquidez, ninguna salida funciona, y su admin podría llevarse todo | Documentado. Mainnet va **sin bóveda**. En Testnet, el [`puente`](../contracts/puente/src/lib.rs) no tiene admin, pausa ni `upgrade`, el admin del vault solo puede sumar interés, y una semilla fija evita que el resto de una garantía trabe a otra |
| Media | **M1.** `retirar(cuenta, destino)` dejaba que una cuenta congelada por el emisor cobrara en otra cuenta | **Corregido:** si `destino` no es la cuenta, el contrato exige que esté autorizada (`CuentaCongelada`) |
| Media | **M2.** El propietario no firma al crear, así que cualquiera podía sumarle reclamos y disputas a su historial | **Corregido:** el historial anota solo a las cuentas que firman, inquilino y administradora |
| Media | **M3.** El contrato creía lo que la bóveda decía que pagaba, y aceptaba un depósito por 0 cuotas | **Corregido:** exige cuotas > 0 (`BovedaInvalida`) y usa el USDC que llegó de verdad |
| Baja | **B1.** Un retiro parcial podía pedir 0 cuotas y hacer fallar `reclamar` | **Corregido** (10/12, ver M-01 de la sección 6): con 0 cuotas no se toca la bóveda; el redondeo ahora es hacia abajo |
| Baja | **B2.** Uno puede fabricarse historial con garantías mínimas entre cuentas propias | Decisión de diseño (ver B-03 de la sección 6): cada garantía cuesta la tarifa y el historial se lee con cuidado (grilling, pregunta 59) |
| Baja | **B3.** Un rol podía ser el propio contrato, el recibo o la bóveda, y esa plata quedaba trabada | **Corregido:** `validar` lo rechaza (`CuentaInvalida`) |
| Baja | **B4.** La misma prueba podía sostener dos rubros | **Corregido:** `RubrosInvalidos` |
| Info | El tope de un año para toda la disputa (art. 120, Ley 7527) solo lo controlaba la web | **Corregido:** `validar` rechaza plazos que sumen más de un año, y desde el 10/12 el arbitraje corre desde que vence la mediación (I-02 de la sección 6) |
| Info | Conciliador y árbitro deciden solos; no hay upgrade ni pausa; la TTL del wasm hay que vigilarla; si Circle congela el contrato, todo pago queda retenido | Decisiones de diseño, documentadas |

Lo que está bien: autorización de cada rol, bordes de cada plazo, aritmética con chequeo,
conservación de fondos, que ningún pago trabe un cierre, constructor, y que el recibo solo lo acuña
el contrato y no se transfiere.

Verificación (7/12): `bash scripts/contratos.sh test` daba 38 tests de garantía y 1 del recibo.
Después de los arreglos del 10/12 son 43 de garantía, 1 del recibo y 2 de la bóveda de prueba,
todos pasan, y `cargo clippy --all-targets -- -D warnings` no da advertencias.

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

## 6. Segunda revisión (9/12/2026) y arreglos (10/12/2026)

Una segunda revisión del contrato, sobre el commit `4913ac4`, con Scout (CoinFabrik) además de la
lectura manual. Encontró 1 hallazgo medio, 3 bajos y 8 informativos. Los arreglos están en el
contrato desplegado el 20/12/2026, que usa bóveda: M-01, que solo aparece con bóveda, ya está corregido ahí.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media | **M-01.** Con cuotas caras, el retiro parcial de `reclamar` redondeaba las cuotas hacia arriba y podía quemarlas todas aunque quedara saldo. Al cerrar, ese saldo se pagaba con USDC de otras garantías (tarifas retenidas o pagos `retirables`) | **Corregido:** `sacar` redondea hacia abajo, así lo guardado conserva siempre sus cuotas, y nunca paga capital sin cuotas que lo respalden. Si la parte da 0 cuotas, esa plata llega al cierre. Tests `el_reclamo_parcial_con_cuotas_caras_no_paga_con_plata_ajena` y `con_cuotas_caras_el_propietario_cobra_todo_lo_reclamado` |
| Baja | **B-01.** La bóveda de prueba daba cuotas por `depositar` sin comprobar que el token llegó | **Corregido:** solo da cuotas si su saldo pasa lo registrado en el monto (`DepositoSinFondos`). La interfaz `Boveda` documenta que el adaptador real tiene que hacer lo mismo. Test `depositar_sin_transferir_no_da_cuotas` |
| Baja | **B-02.** Una propuesta de acuerdo no vencía: se podía aceptar en otra etapa, y quedaba huérfana al cerrar | **Corregido:** la propuesta vale en la etapa en que se hizo; se borra al pasar a mediación, a arbitraje y al cerrar. Test `la_propuesta_de_acuerdo_vale_solo_en_su_etapa` |
| Baja | **B-03.** Historial fabricable entre cuentas propias (es la B2 de arriba) | Decisión de diseño: el contrato no puede saber si dos cuentas son de la misma persona. Cada garantía fabricada cuesta la tarifa, y el evento `Creada` de cada una nombra a la administradora y al inquilino, así se ve quién opera con quién |
| Info | **I-01.** `retirar` usa `authorized`, que solo existe en un Stellar Asset Contract | Nota: el token del despliegue es USDC, que es un SAC. Quedó documentado en `retirar` |
| Info | **I-02.** El plazo del árbitro corría desde que alguien movía el estado, así que el cierre podía pasar del año | **Corregido:** el arbitraje corre desde que vence la mediación. Test `el_plazo_del_arbitraje_corre_desde_que_vence_la_mediacion` |
| Info | **I-03.** Algunas escrituras (`disputar`, `proponer_acuerdo`, `retirar`, `cancelar`) no renovaban la instancia | **Corregido:** cada guardado renueva la instancia. Test `cada_cambio_de_estado_renueva_la_instancia`. En un alquiler largo, la garantía se renueva con `extender` o con la restauración automática de la red |
| Info | **I-04.** `unwrap()` sobre datos del constructor | **Corregido:** error propio `SinConfiguracion` en los tres contratos |
| Info | **I-05.** Sumas de totales sin `checked_*` | No es un defecto: `overflow-checks = true` aborta igual que un `checked_*`, y los montos están acotados por el token |
| Info | **I-06.** `min_plazo` de 60 s en Testnet | Decisión de despliegue para la demo; en mainnet, `MIN_PLAZO_PRODUCCION` (3 días) |
| Info | **I-07.** soroban-sdk 28.0.0, con la 30 disponible | Sin cambio: el wasm desplegado está verificado con SEP-55 sobre esta versión |
| Info | **I-08.** Sin upgrade ni admin | Decisión de diseño: cualquier arreglo es un contrato nuevo |

Scout después de los arreglos: 99 detecciones (eran 103), ninguna real salvo la versión del SDK
(I-07). Las sumas sin `checked_*` están cubiertas por `overflow-checks`; los eventos que pide
`storage_change_events` se publican en la función o en `cerrar`; la bóveda de prueba ahora emite
eventos y ya no usa `assert!`.

## 7. Revisión del vault y el inversor (semana 5, 16/12/2026)

Revisión propia de `contracts/vault` y `contracts/inversor` antes de desplegarlos: lectura con
asistencia de IA y pruebas aparte de cada sospecha. No es una auditoría externa.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media | **V-01.** Con muy pocas unidades de share en circulación, depositar y retirar en ronda inflaba el precio por redondeo. En la prueba, con 58 vueltas, quien depositaba después 3.000 USDC perdía 174,48. Con una más, según una simulación posterior, perdía todo | **Corregido:** cada cuenta tiene 0 shares o al menos 1 (`MenosDelMinimo`). Tests `nadie_infla_el_precio_con_restos_de_shares` y, para que el mínimo de uno no trabe a otro, `los_restos_de_uno_no_traban_el_retiro_de_otro` en los dos contratos |
| Baja | **V-02.** El test del intruso en `accrue` fallaba también por la transferencia, así que no probaba solo el permiso | **Corregido:** se agregó el caso en que el admin autorizó la transferencia pero no `accrue` |
| Baja | **V-03.** `scripts/vault.sh` daba por bueno cualquier fallo como rechazo | **Corregido:** comprueba el motivo |
| Baja | **V-04.** La web no decía cuánto USDC le cuesta al admin cada `accrue` | **Corregido:** lo muestra antes de firmar |
| Info | **V-05.** Si alguien deposita entre que el admin prepara y firma `accrue`, el interés cambia y la llamada puede fallar | Aceptado: no se pierde nada y se repite |
| Info | **V-06.** El admin es una sola cuenta y decide cuánto rinde el vault | Decisión de diseño de la simulación: solo puede sumar plata, no sacarla |

Comprobado y sin hallazgos: el permiso que el inversor le da al vault cubre una sola transferencia
con monto exacto; si el vault falla, Soroban deshace toda la llamada; los desbordes cortan la
transacción; y la interfaz declarada coincide con la del vault.

**Scout** (cargo-scout-audit 0.3.17, en Ubuntu) analizó los dos contratos. Avisos y respuesta:

| Aviso | Cantidad | Respuesta |
| :-- | :-- | :-- |
| Crítico: posible desborde en sumas y restas | 13 en el vault, 6 en el inversor | No aplica: `overflow-checks = true` en `Cargo.toml` corta la transacción si un número se pasa |
| Medio: `unwrap` | 3 y 2 | No aplica: leen admin, token y números que el constructor siempre guarda |
| Medio: adelantarse a otra transacción (en `accrue`) | 1 | Es V-05, aceptado |
| Mejora: versión del SDK | 1 y 1 | Se mantiene la 28.0.0, la misma de los contratos ya desplegados y probados |
| Mejora: emitir un evento al guardar (`depositar`, `retirar`, `accrue`, `invertir`) | 3 y 2 | Ya lo hacen: el evento sale al final de cada función |
| Mejora: `assert` que corta con pánico | 1 en el vault | Está en un test, no en el contrato |

Se compararon los contratos con auditorías publicadas de otros vaults de Stellar, buscadas con
Stellar Raven. La falla que más se repite es inflar el precio mandando tokens al contrato por fuera
([Alula](https://stellarsecurityportal.com/report/70), [Peridot](https://stellarsecurityportal.com/report/83),
[Blend](https://stellarsecurityportal.com/report/1)). Acá no pasa: los activos se llevan en una
cuenta interna y hay un mínimo de 1 share por cuenta.

Al probar la web contra Testnet apareció **V-07** (Baja, **corregido**): 10 USDC recién invertidos
se leían como 9,99 y "ganaste -0,00", por la última cifra que el vault redondea a su favor. Ahora se
muestra al centavo más cercano.

## 8. Revisión de la web y del vault publicados (17/12/2026)

| Fuente | Resultado |
| :-- | :-- |
| Lighthouse 13 (Google), web publicada | Celular 97 · 100 · 100 · 100. Escritorio 100 · 100 · 100 · 100 |
| Guía de performance de Cloudflare | La web pedía dos veces el historial al abrir, y el pie de página saltaba |
| Stellar Raven | Comparamos con dos auditorías de vaults del corpus, las dos de abajo |

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Web | **W-01.** Al abrir hacía 33 pedidos al RPC, 14 repetidos | **Corregido:** espera la primera lectura del vault. Quedan 19 |
| Web | **W-02.** El pie aparecía y bajaba al cargar (CLS 0,04 en escritorio y 0,08 en celular) | **Corregido:** CLS menor que 0,001 en los dos |
| Web | **W-03.** El RPC guarda los eventos unos 7 días. Después, el gráfico perdía el arranque en 1,00 y la web decía que no había movimientos | **Corregido:** con un solo `accrue` el arranque se dibuja siempre, y el texto explica los 7 días y enlaza a Stellar Expert |
| Vault | Inflar el precio de la share: OS-DIX-ADV-03 en DeFindex ([OtterSec](https://stellarsecurityportal.com/report/43)) | Ya cubierto: los activos van en una cuenta interna y cada cuenta tiene 0 shares o al menos 1 (V-01) |
| Inversor | Creer el monto que informa otro contrato, en Templar ([Halborn](https://stellarsecurityportal.com/report/99)) | Ya cubierto: al retirar paga la diferencia de saldo, no lo que dice el vault |
| Info | El vault y el inversor no tienen la verificación SEP-55 que sí tiene la garantía | Sin cambio: agregarla obliga a desplegar contratos nuevos |

Además, un revisor de IA aparte, sin ver las conclusiones de arriba, leyó los dos contratos, sus tests y los
cambios de la web. No encontró fallas altas ni críticas en los contratos. Lo que anotó:

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Web | **W-04.** Si fallaba la lectura de los movimientos, la web lo mostraba como si no hubiera | **Corregido:** avisa que no se pudieron leer |
| Baja | **V-08.** `accrue` recibe un porcentaje, no un monto: si alguien deposita justo antes, el admin paga más interés y esa persona se lleva una parte | Sin cambio: es una simulación en Testnet. Con dinero real haría falta un tope en USDC |
| Info | **V-09.** Con el precio sobre 1, quien ya tiene shares y deposita la unidad mínima (0,0000001) directo en el vault puede recibir 0 shares | Sin cambio: pierde solo esa unidad mínima. Por el inversor no pasa, porque rechaza 0 shares |

## 9. El puente y el cambio de fecha (20/12/2026)

Revisión propia, con asistencia de IA, de `contracts/puente` y de `proponer_fin` / `aceptar_fin`, ya
desplegados en Testnet. No encontramos forma de robar, inflar shares ni trabar la plata de otro. Los
límites P-01 a P-04 son bajos y ya están corregidos, cada uno con su test, en los contratos
de la v2.0.0 y en los que la siguen.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Baja | **P-01.** `retirar` a otra cuenta falla si la cuenta original no tiene línea de confianza de USDC: el token corta con error en vez de responder que no está autorizada | **Corregido:** si el token no puede confirmar el permiso, responde `CuentaCongelada`. Se cobra en la misma cuenta al recrear la línea |
| Baja | **P-02.** `MAX_DURACION` cuenta 10 años desde cada cambio de fecha, no desde que se creó la garantía. Con prórrogas sucesivas se puede pasar | **Corregido:** la garantía guarda cuándo se creó y el tope se cuenta desde ahí |
| Baja | **P-03.** Una propuesta de fecha no se puede cancelar, y `fin_propuesto` la sigue mostrando después del cierre | **Corregido:** al cerrar se borra y, desde la v3.0.0, `cancelar_fin` la da de baja |
| Baja | **P-04.** `validar` rechaza al puente como parte de una garantía, pero no al vault que está detrás. Lo que se le pagara al vault quedaría ahí | **Corregido:** `validar` rechaza también el vault que está detrás del puente |
| Info | **P-05.** `extender` no renueva el recibo, el puente ni el vault | Sin cambio: lo archivado se restaura pagando la renta |
| Info | **P-06.** El redondeo del vault puede dejar la devolución 0,0000001 USDC abajo si no hubo rendimiento | Sin cambio: el vault redondea a su favor para que nadie cobre plata ajena |

## 10. Revisión general del repo (21/12/2026)

Los contratos no cambiaron: los seis `.wasm` compilados dan el mismo SHA-256 que antes de este trabajo.
Lo nuevo son pruebas, controles, documentos y la web separada en capas.

| Fuente | Resultado |
| :-- | :-- |
| Pruebas al azar (`proptest`) | Cuatro propiedades nuevas en el vault y el puente. Pasan también con 3.000 y 1.000 secuencias por propiedad |
| Fallas a propósito en el código | Rompimos el código de cuatro maneras. Las pruebas al azar detectan tres. La cuarta, el redondeo de cuotas al sacar (M-01), no: la cubren tests específicos de la garantía |
| Scout | Versión 0.3.17 sobre los cuatro contratos: 112 avisos (puente 9, garantía 70, vault 22, inversor 11), ninguno es una falla real. Detalle abajo |
| Lighthouse 13 (Google), web publicada | Celular 97 · 100 · 100 · 100. Escritorio 99 · 100 · 100 · 100 |
| `gitleaks` | 85 commits, sin claves filtradas |
| `npm audit --omit=dev` | 29 avisos (8 altos), todos por librerías del kit de billeteras. El único arreglo que ofrece es volver a la versión 1.9.2 |
| `cargo audit` | 4 avisos de vulnerabilidad y 14 advertencias en las dependencias de Rust. Revisados en la [sección 12](#12-librerías-accesibilidad-y-sep-56-21122026) |
| `npm run salud` | Las cuentas del vault, el puente, la garantía y los recibos cierran entre sí. Quedan entre 175 y 179 días de renta |
| Stellar Raven | Los hallazgos típicos en vaults (inflar la share, creerle el monto a otro contrato) ya estaban cubiertos: ver la sección 8 |

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Web | **G-01.** Un solo archivo de 789 líneas juntaba billetera, lecturas, escrituras y formato | **Corregido:** está partido en módulos en `frontend/src/stellar/` |
| Web | **G-02.** El gráfico del precio cargaba una librería de 418 KB | **Corregido:** es un SVG propio, sin librería |
| Info | **G-03.** El vault no sigue la interfaz estándar de vaults, [SEP-56](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0056.md) | **Corregido** en el vault de Blend, que ahora sigue SEP-56 y SEP-41. El de la tarea queda como lo pide la consigna |
| Info | **G-04.** `main` no tiene protección de rama en GitHub | Sin cambio: es una configuración de la cuenta |

Los avisos de Scout y la respuesta:

| Aviso | Cantidad | Respuesta |
| :-- | :-- | :-- |
| Posible desborde en cuentas | 63 | `overflow-checks = true` corta la transacción si un número se pasa |
| Falta un evento al guardar | 26 | En el puente lo leímos: el evento sale al final de cada función. En los otros tres es la misma respuesta de las secciones 6 y 7 |
| `unwrap` | 7 | Leen datos que el constructor siempre guarda |
| `transfer_from` sin restricción | 1 | Lo paga la administradora, que firma, y el monto es la tarifa fija del contrato |
| Lista recibida como parámetro | 1 | Los rubros tienen un máximo, `MAX_RUBROS` |
| Consulta en una lista | 1 | La lista tiene como mucho tres cuentas internas |
| Adelantarse a `accrue` | 1 | Es una simulación en Testnet: ver V-08 en la sección 8 |
| Código de los tests (`assert`, importar contratos) | 8 | No llega al contrato |
| Versión del SDK | 4 | Se mantiene la 28.0.0, la de los contratos desplegados |

## 11. El vault con Blend (21/12/2026)

Revisión propia, con asistencia de IA, de `contracts/vault-blend`. Eran 13 tests, que corren contra el
`.wasm` real del pool de Blend v2. Solo están simulados el oráculo y el seguro del pool.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Alta | **BL-01.** El permiso para que Blend cobre se daba antes de una lectura. En Soroban ese permiso vale solo para la llamada siguiente, así que ningún depósito entraba | **Corregido** antes de desplegar: lo encontraron los tests |
| Info | **BL-02.** Si casi todo el pool está prestado, el retiro falla con `BlendRechazo` hasta que haya plata libre | Es propio de prestar. Hay un test y la web lo avisa. Se puede retirar una parte |
| Info | **BL-03.** Una pérdida grande en Blend baja el precio de la share | Es propio de prestar. La web lo avisa |
| Info | **BL-04.** Los BLND que el pool pudiera repartir no se cobran | Sin cambio: no hay función para reclamarlos |
| Info | **BL-05.** El pool de Blend tiene su propio administrador y su oráculo | Fuera de este repo: hay que elegir bien el pool, que queda fijo al desplegar |

La cuenta del interés que muestra la web se comparó con la red el 21/12/2026: 10,62 % anual calculado y
10,62 % medido entre dos lecturas separadas por 45 segundos. Es interés simple, en la red de prueba.

## 12. Librerías, accesibilidad y SEP-56 (21/12/2026)

### Las librerías de Rust

`cargo audit` marcaba 4 vulnerabilidades y 14 advertencias. Lo que importa es si llegan al contrato, así que
las cruzamos con `cargo tree --target wasm32v1-none -e normal,no-proc-macro`, que lista lo que entra en el `.wasm`.

| Librería | Aviso | ¿Entra en el contrato? | Qué hicimos |
| :-- | :-- | :-- | :-- |
| `serde_json` | RUSTSEC-2026-0649 y 0650 | No | **Actualizada** a 1.0.157 |
| `serde` y dos más | Versión retirada | No | **Actualizadas** a 1.0.230 |
| `crypto-bigint` | RUSTSEC-2026-0387 | No: es del simulador de red que usan los tests | Depende de una versión nueva del SDK |
| `curve25519-dalek` | RUSTSEC-2026-0620 | No: ídem | Ídem |
| `heapless` | 9 advertencias, sobre `Deque`, `IndexMap`, `SortedLinkedList`, `Spsc` y otras | Sí, por `stellar-strkey` | Nada: esa librería usa solo `String` y `Vec`, que no están en los avisos |
| `chrono` y `paste` | Sin mantenimiento | No | Nada |

Quedan 2 vulnerabilidades y 11 advertencias, y ninguna alcanza a los contratos.

### Accesibilidad de la web

Pasamos axe 4.14 (WCAG 2.2 AA y buenas prácticas) por las seis pantallas, en escritorio y en celular: sin
fallas. axe no puede medir texto sobre degradados ni varias cosas del teclado. Eso lo revisamos aparte:

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Web | **A-01.** Textos claros sobre la parte más clara del cielo: hasta 3,3 de contraste, y hacen falta 4,5 | **Corregido:** el cielo es más oscuro y esos textos, más claros |
| Web | **A-02.** El borde de los campos casi no se veía | **Corregido:** ahora contrasta más de 3 a 1 |
| Web | **A-03.** Con teclado había que pasar por todo el menú, y el foco no se veía sobre lo oscuro | **Corregido:** hay un «Saltar al contenido» y el foco cambia de color según el fondo |
| Web | **A-04.** Un lector de pantalla no se enteraba de los errores ni del cambio de pantalla | **Corregido:** los avisos se anuncian, y cada pantalla cambia el título y lleva el foco |

### Lo nuevo de los contratos

La garantía suma elegir si se invierte y dar de baja una propuesta de fecha. El vault de Blend suma SEP-56 y
SEP-41. Son 108 tests en total, 22 de ellos en el vault de Blend.

Después, una revisión aparte leyó todo el cambio sin haberlo escrito y volvió a correr los tests. No encontró
cómo robar ni trabar plata. Dejó tres puntos:

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media, a futuro | **R-01.** Un reclamo parcial devuelve en el acto lo no reclamado. Si el depósito estuviera en Blend y el pool no tuviera plata libre, el reclamo se revierte entero, y si sigue así hasta que vence el plazo, el propietario pierde el derecho a reclamar | Hoy no puede pasar: los alquileres no van a Blend. Hay que resolverlo **antes** de conectarlos, por ejemplo guardando el reclamo aunque la devolución quede pendiente |
| Baja | **R-02.** El vault de Blend ahora emite `deposit` y `withdraw`, como pide SEP-56, en lugar de `vault_deposito` y `vault_retiro` | A propósito. Quien lea los eventos viejos tiene que cambiar los nombres |
| Baja | **R-03.** Si Blend rechaza, el inversor lo informa como `VaultNoResponde` y no como `VaultRechazo`, porque no conoce el código 206 | Aceptado: la operación se revierte igual, y el inversor sigue siendo el de la tarea |

## 13. Segunda auditoría (21/12/2026)

Con la v3.0.0 ya desplegada, tres revisores de IA que no habían escrito el código miraron por separado los contratos,
la web y los documentos. Sigue siendo una revisión propia, no la de una firma. En los contratos no apareció ninguna
forma de robar ni de trabar la plata de otro.

### Contratos: anotado para la próxima versión

Arreglarlos obliga a desplegar de nuevo, así que por ahora se avisan.

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Baja | **N-01.** El inquilino firma los términos, pero la cuenta que administra no está entre ellos. Alguien podría crear una garantía igual con otra administradora y pasarle ese número | **Avisado en la web:** antes de depositar muestra esa dirección entera y pide compararla. En el contrato, `depositar` tendría que recibirla |
| Baja | **N-02.** `extender` no renueva nada si quedan más de 30 días, así que nadie puede renovar por adelantado | Pendiente: usar un umbral más alto. La sección 1 decía otra cosa y está corregida |
| Info | **N-03.** Se puede cargar el token como propietario, y ese pago quedaría en el token | Error de quien carga los datos, que el inquilino ve |
| Info | **N-04.** `retirar` acepta como destino un contrato del propio sistema | Solo perjudica a quien lo elige |
| Info | **N-05.** El USDC que alguien mande suelto al puente se lo lleva el próximo que opera | No es plata de ninguna garantía |
| Info | **N-06.** Si el emisor quitara USDC del contrato, faltaría para los últimos en cobrar | Propio de un token con esos poderes. No verificamos qué permisos tiene activos el emisor |
| Info | **N-07.** `min_plazo` admite al desplegar valores que dejan el contrato inútil | Lo elige quien despliega |
| Info | **N-08.** El vault de Blend acepta como destino al propio vault, y ese USDC queda trabado | Solo perjudica a quien lo elige |
| Info | **N-09.** Las shares del vault de Blend no miran si una cuenta está congelada por el emisor | El cobro en USDC sí lo controla el token |

### Web: corregido

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Alta | **W-05.** Un punto decimal se borraba: `1.5` se leía como 15 | **Corregido:** el punto es de miles solo si agrupa de a tres, lo dudoso se rechaza y el botón muestra el monto que se firma |
| Alta | **W-06.** El inquilino depositaba sin ver los plazos, la huella del contrato ni las direcciones enteras | **Corregido:** ve todo antes de firmar, y un aviso si tiene menos de 3 días para responder. Si un documento no coincide, no puede depositar |
| Media | **W-07.** Los errores del USDC se explicaban con la tabla de la garantía, que usa los mismos números | **Corregido:** se mira qué contrato dio el error |
| Media | **W-08.** Una transacción lenta se informaba como fallida, y se podía repetir un pago | **Corregido:** espera hasta que entra, falla o vence. Si no se sabe, lo dice y da el enlace |
| Media | **W-09.** Se pedían más de 100 datos para armar los enlaces de la historia | **Corregido:** el enlace sale del número de operación, sin pedidos extra |
| Media | **W-10.** Si Horizon no respondía, la web decía que la cuenta no existía | **Corregido:** avisa del corte y deja probar de nuevo |
| Media | **W-11.** Solo se veían las últimas 40 garantías | **Corregido:** se pueden buscar las anteriores |
| Media | **W-12.** Los procesos de GitHub usaban código externo sin versión fija, y el que corre `npm` podía publicar | **Corregido:** todo fijado por huella, y solo el último paso publica |
| Baja | **W-13.** Doce detalles: configuración fallida que quedaba guardada, garantía vencida que ofrecía depositar, lista que no se actualizaba sola, pérdidas que no se mostraban, pruebas repetidas, política de contenido y textos | **Corregidos** |
| Media | **W-14.** Con dos garantías sin depositar, el permiso de USDC gastado en una seguía figurando en la otra: el paso 1 quedaba apagado y el depósito fallaba hasta recargar | **Corregido:** el permiso se relee en cada actualización |
| Media | **W-15.** La portada simulaba un 5 % por mes, casi 80 % por año, y el APY contaba cada `accrue` como un mes: prometía un rendimiento irreal | **Corregido:** cada `accrue` cuenta como un año. El ejemplo es 5 % por año y lo dice al lado del número |

### Documentos: corregido

Los 15 días no están en el articulado del 25.288; el laudo admite nulidad y revisión; faltaban la prórroga automática de la
Ley 7527 y el costo del arbitraje; y no está resuelto si DepoVuelve debe inscribirse ante la SUGEF. Todo está en
[costa-rica.md](costa-rica.md) y en el [plan de negocio](negocio.md), que ahora tiene costos.

## 14. Tercera auditoría (22/12/2026)

Cuatro revisores de IA que no habían escrito el código miraron por separado los contratos, la web, los documentos y
el repositorio. No apareció ninguna forma de robar ni de trabar plata. Sí dos fallas medias en la garantía, que
quedaron corregidas y desplegadas el mismo día en la v3.1.0.

### Contratos

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media | **C-01.** Con un reclamo parcial y el vault en pérdida, el propietario no cobraba primero. Depósito de 2.500, el vault pierde 1.250, reclamo de 1.000: cobraba 500 y el inquilino 750. Los documentos y la web decían lo contrario. El test solo probaba el reclamo del 100 % | **Corregido:** al reclamar solo se devuelve lo que sobra después de cubrir lo reclamado. Ahora cobran 1.000 y 250. Dos tests nuevos. Desplegado en la v3.1.0 |
| Media | **C-02.** El plazo del árbitro corre desde que vence la conciliación. Si el caso pasaba tarde, el arbitraje nacía vencido y el propietario perdía todo sin laudo | **Corregido:** el árbitro tiene siempre 7 días desde que le llega el caso, o su plazo entero si es más corto. Solo en ese caso el total puede pasar el año: los 7 días corren desde el pase, así que conviene pasar el caso apenas vence la conciliación (lo puede hacer cualquiera). Desplegado en la v3.1.0 |
| Baja | **C-03.** El evento de un pago retenido no decía de qué garantía era ni por qué | **Corregido:** lleva el número y el motivo. Desplegado en la v3.1.0 |
| Baja | **C-04.** En el vault de Blend, un permiso con un vencimiento más largo que el que guarda la red fallaba con un error interno | **Corregido:** lo rechaza con `VencimientoInvalido`. Desplegado en la v3.1.0 |
| Baja | **C-05.** El vault de Blend responde `BlendRechazo` también cuando a quien cobra le falta la línea de confianza, y el comentario no lo decía | **Corregido** el comentario |
| Baja | **C-06.** El historial decía contar al propietario, y solo cuenta a quien administra | **Corregido** el comentario |
| Baja | **C-07.** `scripts/testnet.sh` anotaba «Rechazado» ante cualquier falla, también un corte de red | **Corregido:** exige que lo haya rechazado el contrato o que falte una firma |
| Info | **C-08.** Faltan tests: una pérdida real de Blend (que baje `b_rate`) y la vida en la red (TTL) de vault, inversor, puente y recibo | **Corregido:** 23 tests nuevos, más los de `extender` y el tope de rubros |

Siguen anotados para la próxima versión N-01 y N-02, y R-01 antes de usar Blend con las garantías.

Verificación (22/12): 136 tests (60 de la garantía, 27 del vault de Blend, 17 del vault, 12 del puente, 10 del
inversor, 8 del recibo y 2 de la bóveda de prueba) y `clippy` sin avisos. Los 23 que se sumaron después de la
auditoría cubren la pérdida real en Blend (una liquidación con deuda incobrable en el contrato de Blend) y el
vencimiento del almacenamiento en el vault, el inversor, el puente y el recibo.

### Web

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media | **W-16.** Si se publicaba una versión nueva con la web abierta, al cambiar de sección quedaba la pantalla en blanco | **Corregido:** un aviso con «Recargar», y recarga sola una vez si falta un archivo |
| Media | **W-17.** La prueba sin billetera se podía trabar: compraba 1.500 USDC enteros en cada ingreso, sin XLM no dejaba entrar y se perdía al recargar | **Corregido:** compra solo lo que falta, entra igual y avisa, se retoma al recargar y hay «Empezar de cero» y «Salir y borrar las cuentas» |
| Media | **W-18.** En Blend, la segunda compra de USDC de prueba fallaba sin explicar que faltaban XLM | **Corregido:** compara el costo con los XLM libres, apaga el botón y lo explica |
| Media | **W-19.** Al quitar una prueba de un reclamo, la fila que quedaba mostraba el nombre del archivo quitado | **Corregido:** cada fila tiene su identidad |
| Media | **W-20.** Si fallaba una lectura al crear una garantía, desaparecía el paso de aprobar la tarifa y «Crear» seguía prendido | **Corregido:** muestra el error con reintento y espera a tener los datos |
| Media | **W-21.** Cerrar el selector de billeteras mostraba un error en inglés | **Corregido:** no es un error y no se muestra |
| Media | **W-22.** El foco del teclado casi no se veía sobre el fondo oscuro | **Corregido:** contorno claro |
| Media | **W-23.** Un piso del edificio era un mes en la portada y un `accrue` con cuenta, sin aclararlo | **Corregido:** lo dice al lado del edificio en cada caso |
| Baja | **W-24.** Diez detalles: error que quedaba en pantalla, datos de la cuenta anterior al cambiar, corte de red leído como saldo 0, doble clic al reclamar, lecturas sin tiempo límite, pantalla de Blend que se redibujaba entera, contraste en celular y controles sin texto para lectores de pantalla | **Corregidos** |
| Baja | **W-25.** Al cerrar una garantía, «Tu historial» seguía mostrando lo de antes hasta recargar | **Corregido:** se vuelve a leer después de cada transacción |
| Baja | **W-26.** El USDC de prueba de Blend se encareció en Testnet: 10 USDC costaban más de la mitad de los XLM de una cuenta nueva | **Corregido:** la web compra de a 5 |

Verificación (22/12): 77 tests de la web. Lo que firma (comprar USDC, empezar de cero, reclamar) no se volvió a probar con cuentas reales.

### Repositorio

| | Hallazgo | Estado |
| :-- | :-- | :-- |
| Media | **P-01.** El aviso a Stellar Expert podía fallar sin que el proceso lo notara, y sin release bajaba el último que hubiera | **Corregido:** `curl` falla si el servidor responde mal, y sin release el paso se corta |
| Media | **P-02.** Dependabot no miraba las librerías de Rust, y proponía un salto mayor de TypeScript que rompe la compilación | **Corregido:** suma `cargo` y deja ese salto para hacerlo a mano |
| Baja | **P-03.** Una publicación de la web podía cortarse por la mitad si llegaba otro cambio | **Corregido:** en `main` no se cancela |
| Info | **P-04.** `npm audit` avisa de 29 problemas en librerías que trae el kit de billeteras (WalletConnect, que la web no activa). No comprobamos si ese código llega a lo publicado | Pendiente: esperar la versión nueva del kit. Bajarlo de versión rompe la web |

### Documentos

Se bajó el tono de las frases que decían más que el código: quién firma las reglas (la inmobiliaria y el inquilino, no
el propietario), que el simulador es una cuenta del navegador, que invertir es opcional, y que en Costa Rica hay dos
proyectos cercanos. Las preguntas difíciles dejaron de citar partes del README que ya no existen.
