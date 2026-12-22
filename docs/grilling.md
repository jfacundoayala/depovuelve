# DepoVuelve: grilling de 90 preguntas

Preguntas duras para antes del pitch, cada una con la mirada de quien la haría. Las respuestas salen
solo de los archivos del repo: `README.md`, `docs/competencia.md`, `docs/costa-rica.md`,
`docs/testnet.md`, `contracts/garantia/src/lib.rs`, `scripts/testnet.sh` y `frontend/src`. Cómo
usarlo: leé una pregunta, contestala en voz alta sin mirar y después compará. Las marcadas con ⚠️
no tienen respuesta resuelta (actualizado el 7/12/2026 después de la auditoría, ver
`docs/auditoria.md`): o no lo sabemos, o no está investigado, o el código no lo cubre. No
las escondas en el pitch: decí que están abiertas y cuál es el próximo paso. Al final hay una lista
de acciones para cerrarlas.

## Resumen

| Bloque | Quién pregunta | Preguntas | ⚠️ |
| :-- | :-- | --: | --: |
| 1 | Jurado del bootcamp | 10 | 2 |
| 2 | Inquilino en Costa Rica | 10 | 2 |
| 3 | Dueño o propietario | 10 | 3 |
| 4 | Corredor o inmobiliaria | 10 | 4 |
| 5 | Abogado costarricense | 10 | 6 |
| 6 | Auditor de seguridad | 10 | 5 |
| 7 | Inversor o SCF | 10 | 6 |
| 8 | Producto y UX | 10 | 4 |
| 9 | Escala, mainnet y operación | 10 | 9 |
| | **Total** | **90** | **41** |

## 1. Jurado del bootcamp

**1. La consigna pide dos mecánicas de dinero. ¿Cuáles usan?**
Respuesta: Las cuatro. Cobrar con `approve` + `transfer_from` (`crear` y `depositar`), guardar y pagar según reglas (el saldo queda hasta `liberar`, `reclamar`, acuerdo, acta o laudo), repartir o devolver según una condición (`devolver_sin_reclamo`, `ejecutar_reclamo_firme`, `liquidar_sin_laudo`) y un token propio que solo el contrato acuña (rDEPO). Está en la tabla "Mecánicas de la consigna" del README.

**2. ¿Dónde veo un `approve` + `transfer_from` de verdad, en la red?**
Respuesta: En `docs/testnet.md`: la inmobiliaria aprueba por cuatro tarifas y cada `crear` las cobra; el inquilino aprueba por el monto y `depositar` lo cobra. En `lib.rs`, `crear` y `depositar` llaman a `transfer_from` del token. Cada paso tiene su link a Stellar Expert.

**3. ¿Qué test prueba que nadie mueve plata sin permiso?**
Respuesta: Los tests firman solo con la cuenta del intruso (`mock_auths`) y comprueban que falla y que no se movió nada. Por ejemplo `un_intruso_no_puede_mover_la_garantia`, `un_intruso_no_puede_usar_el_approve_del_inquilino`, `nadie_acuna_recibos_por_fuera_del_contrato` y `ni_el_propietario_ni_el_mediador_hacen_de_arbitro` (README, "Seguridad"). Hay 46 tests de contrato en total.

**4. ¿Y en Testnet? ¿Puedo ver el intento rechazado en Stellar Expert?** ⚠️
Respuesta: `scripts/testnet.sh` repite tres intentos contra la red (el inquilino transfiere su recibo, el conciliador libera, el propietario lauda) y `docs/testnet.md` los anota como "Rechazado". Pero no tienen link: una llamada rechazada no deja transacción para mostrar. Hay que mostrarlo en vivo o con la salida del script.

**5. ¿Cómo sigo la plata sin conectar una wallet?**
Respuesta: La sección Transparencia lee el saldo de USDC del contrato, los `totales`, los recibos en circulación y cada movimiento con link a Stellar Expert. Los movimientos salen de los eventos del RPC, que guarda unos 7 días; para lo anterior la web enlaza el explorador, porque la API de Stellar Expert rechaza pedidos desde una página web (README, "Transparencia").

**6. ¿Está desplegado?**
Respuesta: Sí, en Testnet: contrato `CCPK…Q4OV` y recibo rDEPO `CBRH…UKBX`, los dos con link en el README. La web está en GitHub Pages.

**7. ¿Cuadran las cuentas después de los casos de prueba?**
Respuesta: Sí. Entraron 2.500 USDC; volvieron 2.170 a inquilinos y 330 a propietarios (150 del acta, 100 del laudo y 80 del acuerdo). Saldo 0 y recibos en circulación 0. Las tarifas, 120 USDC, fueron a la tesorería (`docs/testnet.md`).

**8. ¿Cubren los cuatro caminos de cierre en la red?**
Respuesta: Sí. Caso 1 cierra por acta de conciliación, caso 2 por laudo, caso 3 por acuerdo de las partes y caso 4 por `devolver_sin_reclamo`, ejecutado por un tercero (`docs/testnet.md`).

**9. ¿Cómo lo pruebo sin instalar nada?**
Respuesta: Con "Probar sin billetera": la web crea cuatro cuentas de Testnet en el navegador, las activa con Friendbot, les agrega la línea de confianza y les compra USDC de prueba (`demo.ts`, `USDC_DEMO`). Con plazos en minutos, un caso entero se recorre en un rato.

**10. ¿Cómo sé que el wasm desplegado es este código?** ⚠️
Respuesta: Todavía no se puede. El build verificado (SEP-55) tiene el workflow listo, pero falta publicar la etiqueta y desplegar el wasm del release (`docs/competencia.md`).

## 2. Inquilino en Costa Rica

**11. ¿Quién tiene mi plata mientras vivo en la casa?**
Respuesta: El contrato, no el propietario ni la inmobiliaria. No tiene `admin` ni `upgrade`, y la configuración se fija al desplegar (`__constructor` en `lib.rs`). Solo sale por las reglas que firmaron todos.

**12. Si no hay daños, ¿la plata vuelve sola?**
Respuesta: Casi. Pasado el fin y el plazo de reclamo (15 días por defecto en la web) cualquiera puede ejecutar `devolver_sin_reclamo`, pero alguien tiene que tocar el botón. No hay un proceso automático que lo ejecute. Por eso el README y la web ahora dicen "cualquiera la devuelve", incluso el inquilino.

**13. ¿Me pueden cobrar la pintura o el desgaste normal?**
Respuesta: El reclamo solo acepta cuatro rubros: renta impaga, servicios, daños y limpieza, cada uno con la huella de su prueba (`reclamar`, enum `Concepto`). Los daños se miden contra el acta de entrada que firmaste al depositar. El contrato no puede juzgar si una foto prueba algo: si no estás de acuerdo, disputás y decide un tercero.

**14. ¿Qué pasa si no respondo a un reclamo porque estoy de viaje?** ⚠️
Respuesta: Vencido el plazo de respuesta (10 días por defecto), el reclamo queda firme y cualquiera lo cobra con `ejecutar_reclamo_firme`. La web no manda avisos por correo ni notificaciones: tenés que entrar a mirar. Es el punto más débil para el inquilino.

**15. ¿Pago yo la tarifa?**
Respuesta: No. La paga la inmobiliaria o el propietario en `crear`, y queda retenida hasta tu depósito. El contrato no puede controlar si después la trasladan al alquiler.

**16. Gano en colones. ¿Recupero lo mismo que puse?**
Respuesta: En dólares sí; en colones depende del tipo de cambio. Si el colón se aprecia, el depósito alcanza para menos colones, y si se deprecia, para más. La web lo dice en Crear y en Cómo funciona.

**17. ¿Qué es el recibo rDEPO que me llega?**
Respuesta: Un token que solo el contrato acuña, por el monto que depositaste, y que se quema a medida que la plata sale. No se transfiere ni se vende (`contracts/recibo`, error `NoTransferible`). Sirve para ver en tu wallet cuánto tenés guardado.

**18. ¿El historial público expone mis datos?**
Respuesta: En la cadena solo quedan montos, direcciones y huellas, nunca nombres ni archivos. `historial` cuenta garantías cerradas, devueltas completas y disputas. Pero es público: quien conozca tu dirección lo ve.

**19. ¿Y si el árbitro no decide nunca?**
Respuesta: Vencido su plazo, cualquiera ejecuta `liquidar_sin_laudo` y todo vuelve al inquilino. Además nadie puede darle al propietario más de lo que reclamó con prueba: `laudar`, `registrar_acta` y `aceptar_acuerdo` tienen ese tope.

**20. ¿Qué pasa si pierdo la clave de mi wallet?** ⚠️
Respuesta: No está resuelto. Los pagos van a la dirección del inquilino y `retirar` exige su firma; no hay recuperación de cuenta en el contrato ni en la web.

## 3. Dueño o propietario

**21. Si la plata no está en mi bolsillo, ¿qué gano yo?**
Respuesta: Cobrar un daño real con prueba sin pelear meses, y mostrarle al inquilino que el depósito existe y está a salvo. Si el inquilino no responde, el reclamo queda firme y se cobra solo (`ejecutar_reclamo_firme`).

**22. ¿Puedo cobrar una renta que no me pagaron durante el contrato?**
Respuesta: Sí, con el rubro `RentaImpaga`, pero solo después del fin del alquiler y dentro del plazo de reclamo (`reclamar` rechaza con `AntesDelFin`). Y nunca más que el saldo guardado (`ReclamoExcedeSaldo`).

**23. Si la inmobiliaria cierra o desaparece, ¿cómo reclamo yo?** ⚠️
Respuesta: Hoy no puedo. `reclamar` y `liberar` exigen la firma de `administra`, no del propietario. Si la inmobiliaria no reclama a tiempo, la plata vuelve entera al inquilino.

**24. ¿Y si el daño es mayor que el depósito?**
Respuesta: El contrato solo reparte lo guardado: el reclamo no puede pasar del saldo. Lo que falte queda fuera de DepoVuelve.

**25. ¿Puedo pedir dos meses de depósito?** ⚠️
Respuesta: El contrato no limita el monto; la web sugiere un mes y avisa si el depósito lo supera (`Crear.tsx`). El expediente 25.288 propone un tope de un mes. Si el tope va en el contrato o solo en la web es una pregunta abierta (`docs/costa-rica.md`, punto 8).

**26. ¿El inquilino me puede trabar con una disputa?**
Respuesta: No indefinidamente: cada estado tiene una salida por defecto. Con los plazos de la web (15 de reclamo, 10 de respuesta, 30 de conciliación y 60 de arbitraje), lo más largo son 115 días desde el fin. El riesgo para el dueño es que, si el árbitro no decide, todo vuelve al inquilino.

**27. ¿Qué pasa si el alquiler termina antes o se prorroga?** ⚠️
Respuesta: No está resuelto. No hay fin anticipado ni prórroga. Si se prorroga y nadie reclama, el plazo corre desde el `fin` original y el depósito vuelve antes; si termina antes, la inmobiliaria solo puede `liberar` todo o esperar al fin para reclamar.

**28. ¿Cobro en dólares?**
Respuesta: Sí, en USDC. La ley permite pactar el alquiler en dólares (Ley 7527, arts. 57 y 67), y un depósito en USDC protege a quien cobra en dólares (`docs/competencia.md`).

**29. ¿Puedo ver el historial del inquilino antes de firmar?**
Respuesta: Sí: en Crear, al cargar la dirección del inquilino aparece su historial (`HistorialDe`). Ojo: una cuenta nueva no tiene historial, y un historial vacío no dice nada.

**30. Alquilo directo, sin inmobiliaria. ¿Me sirve?**
Respuesta: Sí. Marcás "Soy el propietario y alquilo directo" y hacés de administradora. `validar` permite que administradora y propietario sean la misma cuenta, y el historial la cuenta una sola vez (`anotar_historial`).

## 4. Corredor o inmobiliaria

**31. ¿Cuánto cuesta la tarifa?** ⚠️
Respuesta: En Testnet son 30 USDC por garantía (`scripts/testnet.sh`), y el contrato acepta hasta 1.000 (`MAX_TARIFA`). El precio real no está definido.

**32. ¿Por qué pagaría yo, si hoy el depósito me queda a mí?** ⚠️
Respuesta: La tesis es que les sirve para mostrar que el depósito existe y está a salvo, y para cobrar con prueba. El README lo dice claro: que paguen por eso todavía hay que validarlo con conversaciones reales.

**33. ¿Sabés cómo trabajamos hoy los corredores con los depósitos?** ⚠️
Respuesta: No. `docs/costa-rica.md` lo marca sin verificar. La acción pendiente es hablar con dos o tres corredores de Escazú o Santa Ana.

**34. ¿Cuál es mi flujo de trabajo?**
Respuesta: Apruebo la tarifa, creo la garantía con las direcciones, el monto, los plazos y las huellas del contrato y del acta de entrada, y le paso el número al inquilino para que deposite. Al terminar, libero todo o reclamo por rubro con prueba dentro del plazo.

**35. ¿Y si el inquilino nunca deposita?**
Respuesta: Cancelo con `cancelar` antes del depósito y la tarifa vuelve entera. Si no cancelo, la garantía queda en `Creada` sin plata adentro, salvo la tarifa.

**36. ¿Puedo retener el depósito para negociar, como hoy?**
Respuesta: No. Lo que no reclamo vuelve al inquilino en el acto (`reclamar`, motivo `NoReclamado`), y mi historial muestra en cuántas garantías reclamé (`con_reclamo`). Es justamente lo que el producto busca.

**37. ¿Puedo cobrar una tarifa distinta a cada cliente?**
Respuesta: No. La tarifa es fija por despliegue y nadie la cambia después (`Config`). Otra tarifa exige otro despliegue.

**38. ¿Qué necesito para empezar?**
Respuesta: Una cuenta de Stellar con línea de confianza de USDC, USDC para la tarifa y XLM para las comisiones de red. La web activa la cuenta y agrega la línea de confianza; el USDC de prueba sale del faucet de Circle.

**39. ¿Quién elige al conciliador y al árbitro?**
Respuesta: Las partes, al firmar el contrato de alquiler. DepoVuelve no los elige (README, "Qué no hace"). El contrato exige que sean cuentas distintas de las partes y entre sí (`PartesRepetidas`).

**40. Ya uso Trustless Work. ¿Por qué otro contrato?** ⚠️
Respuesta: No está decidido. Construir sobre Trustless Work daría afinidad con el ecosistema, pero se pierden el recibo, la tarifa y las reglas propias (`docs/costa-rica.md`, punto 8). El README lo presenta como "el camino natural" para llegar a esas plataformas, sin plan concreto.

## 5. Abogado costarricense

**41. ¿Qué dice la ley sobre el depósito?**
Respuesta: El art. 59 de la Ley 7527 dice que las garantías responden por los alquileres y las demás obligaciones. No fija en qué plazo se devuelve ni qué se puede descontar (`docs/costa-rica.md`).

**42. ¿Los 15 días son ley?** ⚠️
Respuesta: No. Son lo que propone el expediente 25.288 (arts. 59 bis y 59 ter), presentado el 12/11/2025. No encontramos avance en comisión ni dictamen: su estado está sin verificar. En la web son un valor por defecto que se puede cambiar.

**43. ¿Hay tope legal de depósito?**
Respuesta: No hay tope general. El tope de una mensualidad del art. 92 es solo para vivienda de carácter social (cap. X, art. 89).

**44. ¿Un conciliador de una Casa de Justicia va a firmar en un contrato de Stellar?** ⚠️
Respuesta: No lo sabemos. El acuerdo de conciliación tiene autoridad de cosa juzgada (Ley 7727, art. 9), pero eso vale para el acta firmada; el contrato solo guarda su huella con `registrar_acta`. Nadie preguntó todavía a una Casa de Justicia si aceptaría tener una cuenta y firmar.

**45. ¿Es válida la cláusula arbitral en un contrato de alquiler de vivienda?** ⚠️
Respuesta: Los arts. 18 y 58 de la Ley 7727 admiten el arbitraje para conflictos patrimoniales, con laudo definitivo e inapelable salvo revisión. Si esa cláusula vale en un contrato de adhesión con el inquilino no está investigado.

**46. ¿Cómo garantizan que todo cierre antes del año de prescripción?**
Respuesta: La web (`Crear.tsx`) y el contrato (`validar`) rechazan plazos de reclamo, respuesta, conciliación y arbitraje que sumen más de un año (art. 120, Ley 7527). El contrato de Testnet ya lo controla.

**47. ¿El inquilino renuncia a ir a juicio?** ⚠️
Respuesta: El README dice que no: el inquilino puede ir igual a la vía judicial. Pero también dice que el laudo es inapelable. Cómo conviven las dos cosas cuando hay cláusula arbitral no está analizado.

**48. ¿Una huella SHA-256 vale como prueba?** ⚠️
Respuesta: La huella solo prueba que el archivo no cambió desde que se registró; no prueba quién lo hizo ni que diga la verdad. Los archivos los guardan las partes, no DepoVuelve. Su valor ante un juez en Costa Rica está sin investigar.

**49. ¿Un depósito en USDC cuenta como "dólares" para la ley?** ⚠️
Respuesta: No está analizado. La ley permite pactar en dólares (arts. 57 y 67), pero según el BCCR las cripto no son moneda de curso legal y usarlas es "bajo su propio riesgo". Falta una opinión legal sobre si USDC entra en esa regla.

**50. Si se aprueba el 25.288, ¿qué cambia?**
Respuesta: Retener el depósito sin causa pasaría a ser retención indebida (art. 223 del Código Penal), con aviso previo del Ministerio Público. Con DepoVuelve el propietario no puede retener: lo no reclamado vuelve en el acto y, sin reclamo, vuelve todo.

## 6. Auditor de seguridad

**51. ¿Quién puede mover fondos?**
Respuesta: Cada función exige la firma de su rol: `administra` en `crear`, `cancelar`, `liberar` y `reclamar`; el inquilino en `depositar`, `aceptar_reclamo` y `disputar`; el mediador en `registrar_acta` y `sin_acuerdo`; el árbitro en `laudar`. Las salidas por plazo vencido las puede ejecutar cualquiera, pero solo pagan a las partes.

**52. ¿Hay admin, upgrade o pausa?**
Respuesta: No. El contrato no tiene `admin` ni `upgrade` y su `Config` es fija. La contracara: un bug no se arregla; hay que desplegar otro contrato, como ya pasó el 7/12 con el reclamo por rubro.

**53. ¿Lo auditó alguien externo?** ⚠️
Respuesta: No hubo una firma auditora. Hubo una revisión propia (`docs/auditoria.md`): los hallazgos de la auditoría de Runtime Verification a Trustless Work, una revisión con las guías de seguridad de Stellar y OpenZeppelin, y Lighthouse. Se corrigió lo que tenía arreglo acotado; hay 46 tests y los intentos rechazados en Testnet.

**54. ¿Hay algún estado donde la plata quede trabada?** ⚠️
Respuesta: Con depósito, no: cada estado tiene una salida por plazo (`devolver_sin_reclamo`, `ejecutar_reclamo_firme`, `pasar_a_arbitraje`, `liquidar_sin_laudo`). Pero en `Creada` solo `administra` puede `cancelar`: si pierde la clave, la tarifa queda en el contrato para siempre.

**55. ¿Qué pasa si una cuenta no puede recibir USDC?**
Respuesta: `pagar` usa `try_transfer`; si falla, el monto queda a nombre de la cuenta y se cobra con `retirar`. Así un pago nunca traba un cierre. `retirar` borra el saldo antes de transferir, y el estado se guarda antes de pagar en `cerrar`.

**56. ¿Quién fija los plazos y cuál es el mínimo?**
Respuesta: Los fija la administradora en `crear` y el inquilino los acepta al depositar, porque `depositar` exige los mismos términos (`TerminosDistintos`). El mínimo lo fija el despliegue: 60 segundos en Testnet. Existe `MIN_PLAZO_PRODUCCION` de 3 días, pero el contrato no lo exige: hay que desplegar mainnet con ese valor.

**57. ¿La bóveda de rendimiento es segura?** ⚠️
Respuesta: Se fija al desplegar y no se cambia, así que una bóveda con fallas pierde plata de todos. La pérdida la absorbe el inquilino; el propietario cobra primero (`cerrar` usa `al_propietario.min(real)`). En Testnet la bóveda es el vault propio de la semana 5, a través del contrato `puente`, que no tiene admin ni pausa: el admin del vault solo puede sumar interés. El adaptador a Blend para mainnet no está escrito.

**58. ¿Qué impide que el conciliador o el árbitro se queden del lado de uno?**
Respuesta: Nada en la cadena más allá del tope: reparten entre 0 y lo reclamado, sin la firma de las partes en `registrar_acta` ni en `laudar`. La defensa es que los eligen las partes al firmar y que su decisión queda pública con la huella del acta o del laudo.

**59. ¿Se puede inflar o lavar el historial?** ⚠️
Respuesta: Sí. El historial va por dirección: un inquilino con mal historial abre otra cuenta, y alguien con varias cuentas puede crear garantías entre ellas, pagando la tarifa, para fabricarse un historial limpio. El contrato ya no deja ensuciar el historial de un tercero (solo anota a quien firmó), pero fabricarse uno propio sigue siendo posible.

**60. ¿Qué pasa con el almacenamiento en un alquiler de tres años?** ⚠️
Respuesta: Cada `guardar` revisa el TTL y, si quedan menos de 30 días, lo lleva al máximo. Además, `extender` y `extender_historial` los puede llamar cualquiera. Pero nadie los llama solo, y no está comprobado que el TTL máximo de la red alcance para un alquiler largo sin que alguien lo renueve.

## 7. Inversor o SCF

**61. ¿Cuál es el mercado?** ⚠️
Respuesta: 374.709 viviendas alquiladas en 2026, el 19,3 % del total (CRHoy con la ENAHO); el INEC citado por Ecija da 361.847. Cuántas se alquilan en dólares, que es el segmento de entrada, no lo sabemos. Los precios por zona están sin verificar.

**62. ¿Cuántos depósitos no se devuelven?** ⚠️
Respuesta: No hay datos. La Nación dice que el depósito "suele ser motivo de conflicto", y que exista el expediente 25.288 muestra el problema, pero no lo mide.

**63. ¿Quién más hace esto?**
Respuesta: Trustless Work (caso "Security Deposits") y SafeTrust en Costa Rica, BeTrusty en Argentina, Mica en México, y prototipos como Blendlord, Pledge y Caushun (`docs/competencia.md`). Ninguno sigue la Ley 7527 ni la 7727, y los de Costa Rica apuntan a reservas y alquiler vacacional.

**64. ¿Qué le impide a Trustless Work copiarlo mañana?** ⚠️
Respuesta: Nada técnico. La diferencia son las reglas por defecto de la ley costarricense y que decide un tercero, no la plataforma. Que eso sea una ventaja que dure no está probado.

**65. ¿Cómo gana plata?** ⚠️
Respuesta: Con una tarifa fija por garantía que paga la inmobiliaria y va a la tesorería. El rendimiento es del inquilino, no del negocio. No hay precio validado, costos ni proyección.

**66. ¿Por qué Stellar?**
Respuesta: USDC de Circle vía su Stellar Asset Contract, contratos Soroban, Stellar Expert para que cualquiera vea la plata, y un ecosistema de escrow que nació en Costa Rica (Trustless Work). También hay wallets listas con Stellar Wallets Kit.

**67. ¿Qué tracción tienen?** ⚠️
Respuesta: Ninguna fuera de Testnet: cuatro casos propios y la web. No hubo conversaciones con corredores, propietarios ni inquilinos.

**68. ¿Quién es el equipo?** ⚠️
Respuesta: Facundo Ayala, en el Pura Vida Bootcamp (firma del README). Los archivos no dicen nada más sobre equipo, socios ni dedicación.

**69. ¿Por qué Costa Rica?**
Respuesta: Porque la ley no fija plazo ni descuentos, hay un proyecto de ley que pide 15 días y el bootcamp apunta a Costa Rica. El contrato vino del pivote desde Argentina sin cambios de fondo: cambian los valores por defecto y el usuario (`docs/costa-rica.md`, punto 7).

**70. ¿El rendimiento es el gancho?**
Respuesta: No. La bóveda es opcional, y en Testnet el rendimiento es simulado: lo pone el admin del vault. Blendlord y Pledge ya prueban el depósito que rinde; no es la diferencia de DepoVuelve.

## 8. Producto y UX

**71. ¿Un inquilino sin wallet puede usarlo de verdad?** ⚠️
Respuesta: En Testnet sí, con "Probar sin billetera". En producción no hay camino sin wallet: no hay passkeys ni cuentas creadas por la app. Pledge, un competidor, ya usa passkeys.

**72. ¿Es seguro "Probar sin billetera"?**
Respuesta: Para Testnet sí: las claves quedan en el `localStorage` del navegador y no tienen valor (`demo.ts`, `App.tsx`). No sirve para mainnet.

**73. ¿De dónde sale el monto en colones?**
Respuesta: Del tipo de venta del BCCR que publica Hacienda, cuya API solo responde desde Costa Rica. Si no responde, usa una referencia pública y la web avisa que es aproximada (`cambio.ts`).

**74. ¿Se le explica el riesgo cambiario al inquilino?**
Respuesta: Sí. Crear y Cómo funciona dicen que quien gana en colones puede recuperar más o menos colones según el tipo de cambio.

**75. ¿Cómo paso de colones a USDC?** ⚠️
Respuesta: Fuera de DepoVuelve, con exchanges que trabajan con SINPE como Lulubit o Bitso. No hay un ancla de colones en Stellar. Selva trabaja con Circle y SINPE, pero falta confirmar si usa Stellar.

**76. ¿Cuántos pasos tiene el inquilino para depositar?**
Respuesta: Tener cuenta, aceptar USDC (línea de confianza), conseguir USDC, comprobar el acta de entrada, aprobar el monto y depositar. Son dos firmas en el contrato más la preparación de la cuenta.

**77. ¿Cómo comprueba el inquilino que el acta es la que firmó?**
Respuesta: Sube el archivo y la web calcula su huella en el navegador y la compara con la de los términos (`Garantias.tsx`). El archivo no se sube a ningún lado; si lo pierde, la huella no le sirve de nada.

**78. ¿Cómo le llega la garantía al inquilino?**
Respuesta: A mano: la web le dice a la inmobiliaria "pasale el número al inquilino", y él la busca en Garantías.

**79. Si el público son extranjeros, ¿la web está en inglés?** ⚠️
Respuesta: No. Toda la web está en español (`lang="es-CR"`). Para nómadas digitales que no hablan español no hay versión.

**80. ¿Lo probó algún usuario real?** ⚠️
Respuesta: No. No hay pruebas con usuarios ni conversaciones registradas en el repo.

## 9. Escala, mainnet y operación

**81. ¿Cómo funciona el USDC de Circle en mainnet?** ⚠️
Respuesta: Sin investigar. El stack usa USDC por su Stellar Asset Contract, pero qué poderes tiene el emisor sobre los saldos del contrato (por ejemplo, congelarlos) no está estudiado.

**82. ¿Hay KYC de las partes?** ⚠️
Respuesta: Sin investigar. El contrato no guarda datos personales y los archivos no dicen si hace falta KYC ni quién lo haría.

**83. ¿DepoVuelve tiene que inscribirse ante la SUGEF?** ⚠️
Respuesta: Sin investigar. La Ley 10961 obliga a los proveedores de activos virtuales a inscribirse desde el 19/9/2026. El repo sostiene que el contrato no tiene custodio humano y que la conversión la hace un proveedor inscrito, pero no hay opinión legal sobre si cobrar tarifas en USDC cambia eso.

**84. ¿Quién es el conciliador en la práctica?** ⚠️
Respuesta: La idea es una Casa de Justicia (hay 15 y son gratuitas) o un centro de conciliación. Si alguno tendría una cuenta de Stellar y firmaría las actas no está validado.

**85. ¿Quién es el árbitro y cuánto cobra?** ⚠️
Respuesta: Sin investigar. Los archivos dicen que lo pactan las partes, pero no nombran centros de arbitraje ni costos.

**86. ¿Cuánto cuesta cada transacción en mainnet?** ⚠️
Respuesta: Sin investigar. Los archivos no tienen comisiones de red ni costos de almacenamiento por garantía.

**87. ¿Quién ejecuta las devoluciones por plazo y renueva el almacenamiento?** ⚠️
Respuesta: Cualquiera puede, pero nadie lo hace solo. No hay un proceso que llame a `devolver_sin_reclamo`, `liquidar_sin_laudo` o `extender` cuando vencen los plazos.

**88. ¿Qué falta para desplegar en mainnet?** ⚠️
Respuesta: Desplegar con `min_plazo` de 3 días, definir tarifa y tesorería, publicar el build verificado (SEP-55) y un `stellar.toml`, que necesita dominio propio porque GitHub Pages no sirve la raíz. Los scripts de hoy son solo para Testnet.

**89. ¿Qué pasa con los impuestos de la tarifa y del rendimiento?** ⚠️
Respuesta: Sin investigar. No hay nada sobre impuestos en los archivos.

**90. ¿Aguanta muchas garantías?**
Respuesta: Un solo contrato guarda todas, con ids de 1 a `cantidad`, y cada garantía tiene su propia entrada. Para la historia de movimientos de más de 7 días la web depende de Stellar Expert, porque el RPC no guarda más.

## Lo que hay que resolver antes del pitch

| Grupo | Preguntas | Acción concreta |
| :-- | :-- | :-- |
| Validación con el mercado | 31, 32, 33, 61, 62, 65, 67, 80 | Hablar con dos o tres corredores de Escazú o Santa Ana y dos inquilinos extranjeros esta semana. Preguntar cómo manejan hoy el depósito y cuánto pagarían. Anotar las respuestas en `docs/costa-rica.md`. |
| Ley y prueba | 42, 45, 47, 48, 49 | Pedir una consulta corta a un abogado costarricense o a un consultorio jurídico con cinco preguntas: estado del 25.288, cláusula arbitral en contrato de adhesión, arbitraje frente a vía judicial, valor de la huella como prueba y si USDC cuenta como dólares. |
| Conciliador y árbitro reales | 44, 84, 85 | Llamar a una Casa de Justicia y a un centro de arbitraje. Preguntar si firmarían el acta con una cuenta y cuánto cuesta un arbitraje por un depósito. Si no, en el pitch decir "conciliador privado" en vez de Casa de Justicia. |
| Regulación y mainnet | 81, 82, 83, 86, 89 | En el pitch decir "Testnet; regulación sin investigar". Después, armar una lista con Ley 10961, KYC, impuestos y poderes del emisor de USDC, y consultarla antes de mainnet. |
| Huecos del contrato | 23, 27, 54, 59 | Decidir en `docs/diseno.md`: que el propietario pueda reclamar si la administradora no lo hace, fin anticipado y prórroga con dos firmas y cómo leer el historial (una cuenta nueva no prueba nada). |
| Operación automática | 14, 60, 87 | Para mainnet, un proceso que ejecute los plazos vencidos y renueve el almacenamiento, y avisos al inquilino cuando le reclaman. |
| Confianza técnica | 4, 10, 53, 57, 88 | Publicar la etiqueta y desplegar el wasm verificado (SEP-55). Mostrar en vivo un intento rechazado. Decir que no hay auditoría y que la bóveda no se usa hasta tener una. |
| Producto para el público real | 20, 71, 75, 79 | Decir en el pitch que la entrada sin wallet y en inglés es el próximo paso; evaluar passkeys (como Pledge) y una rampa con SINPE ya confirmada sobre Stellar. |
| Estrategia y equipo | 25, 40, 64, 68 | Decidir el tope de un mes (contrato o web) y la relación con Trustless Work antes de presentar, y tener una frase sobre el equipo y la dedicación. |
