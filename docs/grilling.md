# Preguntas difíciles

Son 90, para antes del pitch, cada una con la mirada de quien la haría. Las respuestas salen
solo de los archivos del repo: `README.md`, `docs/semana-4.md`, `docs/negocio.md`, `docs/competencia.md`,
`docs/costa-rica.md`, `docs/auditoria.md`, `docs/testnet.md`, `contracts/garantia/src/lib.rs`, `scripts/testnet.sh` y `frontend/src`. Cómo
usarlo: leé una pregunta, contestala en voz alta sin mirar y después compará. Las marcadas con ⚠️
no tienen respuesta resuelta (actualizado el 21/12/2026 con los contratos de la v3.0.0, ver
`docs/auditoria.md`): o no lo sabemos, o no está investigado, o el código no lo cubre. No
las escondas en el pitch: decí que están abiertas y cuál es el próximo paso. Al final hay una lista
de acciones para cerrarlas.

## Resumen

| Bloque | Quién pregunta | Preguntas | ⚠️ |
| :-- | :-- | --: | --: |
| 1 | Jurado del bootcamp | 10 | 1 |
| 2 | Inquilino en Costa Rica | 10 | 2 |
| 3 | Dueño o propietario | 10 | 4 |
| 4 | Corredor o inmobiliaria | 10 | 4 |
| 5 | Abogado costarricense | 10 | 7 |
| 6 | Auditor de seguridad | 10 | 5 |
| 7 | Inversor o SCF | 10 | 6 |
| 8 | Producto y UX | 10 | 4 |
| 9 | Escala, mainnet y operación | 10 | 9 |
| | **Total** | **90** | **42** |

## 1. Jurado del bootcamp

**1. La consigna pide dos mecánicas de dinero. ¿Cuáles usan?**
Respuesta: Las cuatro. Cobrar con `approve` + `transfer_from` (`crear` y `depositar`), guardar y pagar según reglas (el saldo queda hasta `liberar`, `reclamar`, acuerdo, acta o laudo), repartir o devolver según una condición (`devolver_sin_reclamo`, `ejecutar_reclamo_firme`, `liquidar_sin_laudo`) y un token propio que solo el contrato acuña (rDEPO). Está en `docs/semana-4.md`, tabla "La consigna, punto por punto".

**2. ¿Dónde veo un `approve` + `transfer_from` de verdad, en la red?**
Respuesta: En `docs/testnet.md`: la inmobiliaria aprueba por cuatro tarifas y cada `crear` las cobra; el inquilino aprueba por el monto y `depositar` lo cobra. En `lib.rs`, `crear` y `depositar` llaman a `transfer_from` del token. Cada paso tiene su enlace a Stellar Expert.

**3. ¿Qué test prueba que nadie mueve plata sin permiso?**
Respuesta: Los tests firman solo con la cuenta del intruso (`mock_auths`) y comprueban que falla y que no se movió nada. Por ejemplo `un_intruso_no_puede_mover_la_garantia`, `un_intruso_no_puede_usar_el_approve_del_inquilino`, `nadie_acuna_recibos_por_fuera_del_contrato` y `ni_el_propietario_ni_el_mediador_hacen_de_arbitro`. Hay 108 tests de contratos, 55 de ellos en la garantía.

**4. ¿Y en Testnet? ¿Puedo ver el intento rechazado en Stellar Expert?** ⚠️
Respuesta: `scripts/testnet.sh` repite tres intentos contra la red (el inquilino transfiere su recibo, el conciliador libera, el propietario lauda) y `docs/testnet.md` los anota como "Rechazado". Pero no tienen enlace: una llamada rechazada no deja transacción para mostrar. Hay que mostrarlo en vivo o con la salida del script.

**5. ¿Cómo sigo la plata sin conectar una billetera?**
Respuesta: La sección Transparencia lee el saldo del contrato, los `totales`, los recibos en circulación y cada movimiento con su enlace. La historia completa sale de la API de Stellar Expert y los últimos días, del RPC. Si una fuente falla, usa la otra y lo avisa.

**6. ¿Está desplegado?**
Respuesta: Sí, en Testnet: garantía `CCOR…AZCH` y recibo rDEPO `CCCD…ZDR5`, los dos verificados en Stellar Expert. La web está en GitHub Pages.

**7. ¿Cuadran las cuentas después de los casos de prueba?**
Respuesta: Sí. En los cuatro casos entraron 2.500 USDC; 330 fueron a propietarios (150 del acta, 100 del laudo y 80 del acuerdo) y el resto a inquilinos, con lo que rindió el vault. Queda abierta una garantía de 500 USDC, y los recibos en circulación son esos mismos 500. Las tarifas, 150 USDC, fueron a la tesorería (`docs/testnet.md`).

**8. ¿Cubren los cuatro caminos de cierre en la red?**
Respuesta: Sí. Caso 1 cierra por acta de conciliación, caso 2 por laudo, caso 3 por acuerdo de las partes y caso 4 por `devolver_sin_reclamo`, ejecutado por un tercero (`docs/testnet.md`).

**9. ¿Cómo lo pruebo sin instalar nada?**
Respuesta: Con "Probar sin billetera": la web crea cuatro cuentas de Testnet en el navegador, las activa con Friendbot, les agrega la línea de confianza y les compra USDC de prueba (`demo.ts`, `USDC_DEMO`). Con plazos en minutos, un caso entero se recorre en un rato.

**10. ¿Cómo sé que el wasm desplegado es este código?**
Respuesta: Los contratos de la v3.0.0 figuran verificados en Stellar Expert (SEP-55): el `.wasm` lo compiló GitHub Actions desde este repo, con atestación. Los dos de la tarea de la semana 5, el vault y su inversor, no tienen ese sello.

## 2. Inquilino en Costa Rica

**11. ¿Quién tiene mi plata mientras vivo en la casa?**
Respuesta: El contrato, no el propietario ni la inmobiliaria. No tiene `admin` ni `upgrade`, y la configuración se fija al desplegar (`__constructor` en `lib.rs`). Solo sale por las reglas que firmaron la inmobiliaria y vos.

**12. Si no hay daños, ¿la plata vuelve sola?**
Respuesta: Casi. Pasado el fin y el plazo de reclamo (15 días por defecto en la web) cualquiera puede ejecutar `devolver_sin_reclamo`, incluso el inquilino, pero alguien tiene que tocar el botón. Ojo: el contrato mira la fecha, no si la vivienda se entregó.

**13. ¿Me pueden cobrar la pintura o el desgaste normal?**
Respuesta: El reclamo solo acepta cuatro rubros: renta impaga, servicios, daños y limpieza, cada uno con la huella de su prueba (`reclamar`, enum `Concepto`). Los daños se miden contra el acta de entrada que firmaste al depositar. El contrato no puede juzgar si una foto prueba algo: si no estás de acuerdo, disputás y decide un tercero.

**14. ¿Qué pasa si no respondo a un reclamo porque estoy de viaje?** ⚠️
Respuesta: Vencido el plazo de respuesta (10 días por defecto), el reclamo queda firme y cualquiera lo cobra con `ejecutar_reclamo_firme`. La web no manda avisos por correo ni notificaciones: tenés que entrar a mirar. Es el punto más débil para el inquilino.

**15. ¿Pago yo la tarifa?**
Respuesta: No. La paga la inmobiliaria o el propietario en `crear`, y queda retenida hasta tu depósito. El contrato no puede controlar si después la trasladan al alquiler.

**16. Gano en colones. ¿Recupero lo mismo que puse?**
Respuesta: En dólares sí; en colones depende del tipo de cambio. Si el colón se aprecia, el depósito alcanza para menos colones, y si se deprecia, para más. La web lo dice en Crear y en Cómo funciona.

**17. ¿Qué es el recibo rDEPO que me llega?**
Respuesta: Un token que solo el contrato acuña, por el monto que depositaste, y que se quema a medida que la plata sale. No se transfiere ni se vende (`contracts/recibo`, error `NoTransferible`). Sirve para ver en tu billetera cuánto tenés guardado.

**18. ¿El historial público expone mis datos?**
Respuesta: En la cadena solo quedan montos, direcciones y huellas, nunca nombres ni archivos. `historial` cuenta garantías cerradas, devueltas completas y disputas. Pero es público: quien conozca tu dirección lo ve.

**19. ¿Y si el árbitro no decide nunca?**
Respuesta: Vencido su plazo, cualquiera ejecuta `liquidar_sin_laudo` y todo vuelve al inquilino. Además nadie puede darle al propietario más de lo que reclamó con prueba: `laudar`, `registrar_acta` y `aceptar_acuerdo` tienen ese tope.

**20. ¿Qué pasa si pierdo la clave de mi billetera?** ⚠️
Respuesta: No está resuelto. Los pagos van a la dirección del inquilino y `retirar` exige su firma; no hay recuperación de cuenta en el contrato ni en la web.

## 3. Dueño o propietario

**21. Si la plata no está en mi bolsillo, ¿qué gano yo?**
Respuesta: Mostrarle al inquilino que el depósito existe y está a salvo, y cobrar sin juicio si acepta el reclamo o no responde (`ejecutar_reclamo_firme`). A cambio suelta la plata, que hoy le da liquidez y poder para negociar. Si eso le conviene no está probado.

**22. ¿Puedo cobrar una renta que no me pagaron durante el contrato?**
Respuesta: Sí, con el rubro `RentaImpaga`, pero solo después del fin del alquiler y dentro del plazo de reclamo (`reclamar` rechaza con `AntesDelFin`). Y nunca más que el saldo guardado (`ReclamoExcedeSaldo`).

**23. Si la inmobiliaria cierra o desaparece, ¿cómo reclamo yo?** ⚠️
Respuesta: Hoy no puedo. `reclamar` y `liberar` exigen la firma de `administra`, no del propietario. Si la inmobiliaria no reclama a tiempo, la plata vuelve entera al inquilino.

**24. ¿Y si el daño es mayor que el depósito?**
Respuesta: El contrato solo reparte lo guardado: el reclamo no puede pasar del saldo. Lo que falte queda fuera de DepoVuelve.

**25. ¿Puedo pedir dos meses de depósito?** ⚠️
Respuesta: El contrato no limita el monto; la web sugiere un mes y avisa si el depósito lo supera (`Crear.tsx`). El expediente 25.288 propone un tope de un mes. Si el tope va en el contrato o solo en la web es una pregunta abierta (`docs/costa-rica.md`, punto 8).

**26. ¿El inquilino me puede trabar con una disputa?** ⚠️
Respuesta: No indefinidamente: cada estado tiene una salida por defecto. Con los plazos de la web (15 de reclamo, 10 de respuesta, 30 de conciliación y 60 de arbitraje), lo más largo son 115 días desde el fin, si el caso pasa al árbitro cuando vence la conciliación (cualquiera puede pasarlo; si llega tarde, el árbitro igual tiene 7 días desde ese momento). Pero hay un incentivo malo: si nadie paga al árbitro y no decide, todo vuelve al inquilino. Disputar sin razón le puede salir gratis.

**27. ¿Qué pasa si el alquiler termina antes o se prorroga?** ⚠️
Respuesta: Las dos partes pueden cambiar la fecha con sus dos firmas (`proponer_fin` y `aceptar_fin`). Lo que falta: si el propietario no avisa tres meses antes, la ley prorroga el alquiler tres años (Ley 7527, art. 71) y el contrato no se entera. Si nadie firma la fecha nueva, el depósito vuelve con el inquilino adentro.

**28. ¿Cobro en dólares?**
Respuesta: Sí, en USDC. La ley permite pactar el alquiler en dólares (Ley 7527, arts. 57 y 67), y un depósito en USDC protege a quien cobra en dólares (`docs/competencia.md`).

**29. ¿Puedo ver el historial del inquilino antes de firmar?**
Respuesta: Sí: en Crear, al cargar la dirección del inquilino aparece su historial (`HistorialDe`). Ojo: una cuenta nueva no tiene historial, y un historial vacío no dice nada.

**30. Alquilo directo, sin inmobiliaria. ¿Me sirve?**
Respuesta: Sí. Marcás "Soy el propietario y alquilo directo" y hacés de administradora. `validar` permite que administradora y propietario sean la misma cuenta, y el historial la cuenta una sola vez (`anotar_historial`).

## 4. Corredor o inmobiliaria

**31. ¿Cuánto cuesta la tarifa?** ⚠️
Respuesta: En Testnet son 30 USDC por garantía, y el contrato acepta hasta 1.000 (`MAX_TARIFA`). El precio real no está validado. Trustless Work cobra 0,3 % por liberación: USD 3 en un depósito de 1.000.

**32. ¿Por qué pagaría yo, si hoy el depósito me queda a mí?** ⚠️
Respuesta: No lo sabemos, y es la pregunta más importante. Los motivos posibles son conseguir inquilinos, evitar peleas o que una ley obligue. Si el depósito hoy lo guarda el propietario, la inmobiliaria ni siquiera tiene el problema que le vendemos. Ver `docs/negocio.md`, sección 8.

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
Respuesta: Las partes, al firmar el contrato de alquiler. DepoVuelve no los elige (`docs/semana-4.md`, "Límites"). El contrato exige que sean cuentas distintas de las partes y entre sí (`PartesRepetidas`).

**40. Ya uso Trustless Work. ¿Por qué otro contrato?** ⚠️
Respuesta: No está decidido. Construir sobre Trustless Work daría afinidad con el ecosistema, pero se pierden el recibo, la tarifa y las reglas propias (`docs/costa-rica.md`, punto 8). Tampoco hay un plan concreto para integrarse.

## 5. Abogado costarricense

**41. ¿Qué dice la ley sobre el depósito?**
Respuesta: El art. 59 de la Ley 7527 dice que las garantías responden por los alquileres y las demás obligaciones. No fija en qué plazo se devuelve ni qué se puede descontar (`docs/costa-rica.md`).

**42. ¿Los 15 días son ley?**
Respuesta: No. La ley no fija plazo y el articulado presentado del expediente 25.288 tampoco: los 15 días están en su exposición de motivos y en la prensa. En la web son un valor por defecto nuestro, que se puede cambiar.

**43. ¿Hay tope legal de depósito?**
Respuesta: No hay tope general. El tope de una mensualidad del art. 92 es solo para vivienda de carácter social (cap. X, art. 89).

**44. ¿Un conciliador de una Casa de Justicia va a firmar en un contrato de Stellar?** ⚠️
Respuesta: No lo sabemos. El acuerdo firmado por las partes, con los requisitos del art. 12, tiene autoridad de cosa juzgada (Ley 7727, art. 9). El contrato solo guarda la huella del acta con `registrar_acta` y no comprueba esas firmas. Nadie preguntó todavía a una Casa de Justicia si aceptaría tener una cuenta y firmar.

**45. ¿Es válida la cláusula arbitral en un contrato de alquiler de vivienda?** ⚠️
Respuesta: La Ley 7727 admite el arbitraje para conflictos patrimoniales. Si esa cláusula vale en un contrato de adhesión de vivienda, frente a los derechos irrenunciables de la Ley 7527, no está resuelto: lo tiene que definir un abogado.

**46. ¿Cómo garantizan que todo cierre antes del año de prescripción?** ⚠️
Respuesta: No lo garantizamos del todo. La web (`Crear.tsx`) y el contrato (`validar`) no dejan que los plazos sumen más de un año desde el fin. Pero el art. 120 cuenta el año desde cada hecho: una renta impaga del primer año puede prescribir antes de que se habilite `reclamar`.

**47. ¿El inquilino renuncia a ir a juicio?** ⚠️
Respuesta: No está analizado cómo conviven la cláusula arbitral y la vía judicial. El laudo es definitivo: solo caben nulidad y revisión, que son irrenunciables (Ley 7727, arts. 58 y 64).

**48. ¿Una huella SHA-256 vale como prueba?** ⚠️
Respuesta: La huella solo prueba que el archivo no cambió desde que se registró; no prueba quién lo hizo ni que diga la verdad. Los archivos los guardan las partes, no DepoVuelve. Su valor ante un juez en Costa Rica está sin investigar.

**49. ¿Un depósito en USDC cuenta como "dólares" para la ley?** ⚠️
Respuesta: No está analizado. La ley permite pactar en dólares (arts. 57 y 67), pero según el BCCR las cripto no son moneda de curso legal y usarlas es "bajo su propio riesgo". Falta una opinión legal sobre si USDC entra en esa regla.

**50. Si se aprueba el 25.288, ¿qué cambia?** ⚠️
Respuesta: Retener el depósito sin causa pasaría a ser retención indebida (art. 223 del Código Penal). A favor: acá lo no reclamado vuelve en el acto. En contra: el art. 59 bis dice que «únicamente» se descuentan daños comprobados, así que habría que revisar los rubros de renta, servicios y limpieza.

## 6. Auditor de seguridad

**51. ¿Quién puede mover fondos?**
Respuesta: Cada función exige la firma de su rol: `administra` en `crear`, `cancelar`, `liberar` y `reclamar`; el inquilino en `depositar`, `aceptar_reclamo` y `disputar`; el mediador en `registrar_acta` y `sin_acuerdo`; el árbitro en `laudar`. Las salidas por plazo vencido las puede ejecutar cualquiera, pero solo pagan a las partes.

**52. ¿Hay admin, upgrade o pausa?**
Respuesta: No. El contrato no tiene `admin` ni `upgrade` y su `Config` es fija. La contracara: un error no se arregla, hay que desplegar otro contrato, como ya pasó varias veces en Testnet.

**53. ¿Lo auditó alguien externo?** ⚠️
Respuesta: No hubo una firma auditora. Hay revisiones propias (`docs/auditoria.md`), con asistencia de IA, publicadas con sus hallazgos, 136 tests y los intentos rechazados en Testnet.

**54. ¿Hay algún estado donde la plata quede trabada?** ⚠️
Respuesta: Con depósito, no: cada estado tiene una salida por plazo (`devolver_sin_reclamo`, `ejecutar_reclamo_firme`, `pasar_a_arbitraje`, `liquidar_sin_laudo`). Pero en `Creada` solo `administra` puede `cancelar`: si pierde la clave, la tarifa queda en el contrato para siempre.

**55. ¿Qué pasa si una cuenta no puede recibir USDC?**
Respuesta: `pagar` usa `try_transfer`; si falla, el monto queda a nombre de la cuenta y se cobra con `retirar`. Así un pago nunca traba un cierre. `retirar` borra el saldo antes de transferir, y el estado se guarda antes de pagar en `cerrar`.

**56. ¿Quién fija los plazos y cuál es el mínimo?**
Respuesta: Los fija la administradora en `crear` y el inquilino los acepta al depositar, porque `depositar` exige los mismos términos (`TerminosDistintos`). La web se los muestra antes de firmar y avisa si tiene menos de 3 días para responder. El mínimo lo fija el despliegue: 60 segundos en Testnet; en mainnet serían 3 días (`MIN_PLAZO_PRODUCCION`), pero el contrato no lo exige.

**57. ¿El vault donde rinde el depósito es seguro?** ⚠️
Respuesta: Cada garantía elige si invierte. Si invierte y el vault falla, la pérdida la absorbe el inquilino; el propietario cobra primero. Lo que no se invierte no se toca. En Testnet es el de la semana 5, a través del `puente`. Hay otro vault que presta en Blend, pero los alquileres no van ahí: antes hay que resolver qué pasa si no hay plata libre (R-01 en `docs/auditoria.md`).

**58. ¿Qué impide que el conciliador o el árbitro se queden del lado de uno?**
Respuesta: Nada en la cadena más allá del tope: reparten entre 0 y lo reclamado, sin la firma de las partes en `registrar_acta` ni en `laudar`. La defensa es que los eligen las partes al firmar y que su decisión queda pública con la huella del acta o del laudo.

**59. ¿Se puede inflar o lavar el historial?** ⚠️
Respuesta: Sí. El historial va por dirección: un inquilino con mal historial abre otra cuenta, y alguien con varias cuentas puede crear garantías entre ellas, pagando la tarifa, para fabricarse un historial limpio. El contrato ya no deja ensuciar el historial de un tercero (solo anota a quien firmó), pero fabricarse uno propio sigue siendo posible.

**60. ¿Qué pasa con el almacenamiento en un alquiler de tres años?** ⚠️
Respuesta: Cada operación revisa el TTL y, si quedan menos de 30 días, lo lleva al máximo, que ronda los 180. Un alquiler dura más, así que alguien tiene que llamar a `extender`. Si no, el dato se archiva: no se pierde, pero hay que pagar para restaurarlo.

## 7. Inversor o SCF

**61. ¿Cuál es el mercado?** ⚠️
Respuesta: 374.709 viviendas alquiladas en 2026, el 19,3 % del total (CRHoy con la ENAHO); el INEC citado por Ecija da 361.847. Cuántas se alquilan en dólares, que es el segmento de entrada, no lo sabemos. Los precios por zona están sin verificar.

**62. ¿Cuántos depósitos no se devuelven?** ⚠️
Respuesta: No hay datos. La Nación dice que el depósito "suele ser motivo de conflicto", y que exista el expediente 25.288 muestra el problema, pero no lo mide.

**63. ¿Quién más hace esto?**
Respuesta: Trustless Work (caso "Security Deposits") y SafeTrust en Costa Rica, BeTrusty en Argentina, Mica en México, y prototipos como Blendlord, Pledge y Caushun (`docs/competencia.md`). No encontramos otro pensado para las leyes 7527 y 7727.

**64. ¿Qué le impide a Trustless Work copiarlo mañana?** ⚠️
Respuesta: Nada técnico. La diferencia son las reglas por defecto de la ley costarricense y que decide un tercero, no la plataforma. Que eso sea una ventaja que dure no está probado.

**65. ¿Cómo gana plata?** ⚠️
Respuesta: Con una tarifa fija que paga la inmobiliaria. Las cuentas están en `docs/negocio.md`, y con la tarifa sola no cierran: USD 30 en un contrato de tres años son unos USD 9 por año. Haría falta un cobro que se repita.

**66. ¿Por qué Stellar?**
Respuesta: USDC de Circle vía su Stellar Asset Contract, contratos Soroban, Stellar Expert para que cualquiera vea la plata, y un ecosistema de escrow que nació en Costa Rica (Trustless Work). También hay billeteras listas con Stellar Wallets Kit.

**67. ¿Qué tracción tienen?** ⚠️
Respuesta: Ninguna fuera de Testnet: cuatro casos propios y la web. No hubo conversaciones con corredores, propietarios ni inquilinos.

**68. ¿Quién es el equipo?** ⚠️
Respuesta: Facundo Ayala, en el Pura Vida Bootcamp (firma del README). Los archivos no dicen nada más sobre equipo, socios ni dedicación.

**69. ¿Por qué Costa Rica?**
Respuesta: Porque la ley no fija plazo ni descuentos, hay un proyecto de ley para castigar a quien retiene el depósito y el bootcamp apunta a Costa Rica. El contrato vino del pivote desde Argentina sin cambios de fondo: cambian los valores por defecto y el usuario (`docs/costa-rica.md`, punto 7).

**70. ¿El rendimiento es el gancho?**
Respuesta: No. Invertir es opcional, y en Testnet el rendimiento de los alquileres es simulado: lo pone el admin del vault. Blendlord y Pledge ya prueban el depósito que rinde; no es la diferencia de DepoVuelve.

## 8. Producto y UX

**71. ¿Un inquilino sin billetera puede usarlo de verdad?** ⚠️
Respuesta: En Testnet sí, con "Probar sin billetera". En producción no hay camino sin billetera: no hay passkeys ni cuentas creadas por la app. Pledge, un competidor, ya usa passkeys.

**72. ¿Es seguro "Probar sin billetera"?**
Respuesta: Para Testnet sí: las claves quedan en el `localStorage` del navegador y no tienen valor (`demo.ts`, `App.tsx`). No sirve para mainnet.

**73. ¿De dónde sale el monto en colones?**
Respuesta: Del tipo de venta del BCCR que publica Hacienda, cuya API solo responde desde Costa Rica. Si no responde, usa una referencia pública y la web avisa que es aproximada (`cambio.ts`).

**74. ¿Se le explica el riesgo cambiario al inquilino?**
Respuesta: Sí. Crear y Cómo funciona dicen que quien gana en colones puede recuperar más o menos colones según el tipo de cambio.

**75. ¿Cómo paso de colones a USDC?** ⚠️
Respuesta: Fuera de DepoVuelve, con exchanges que trabajan con SINPE como Lulubit o Bitso. No hay un ancla de colones en Stellar. Selva trabaja con Circle y SINPE, pero falta confirmar si usa Stellar.

**76. ¿Cuántos pasos tiene el inquilino para depositar?**
Respuesta: Tener cuenta, aceptar USDC, conseguir USDC, revisar los términos, comprobar el contrato y el acta, aprobar el monto y depositar. Son dos firmas en el contrato más la preparación de la cuenta.

**77. ¿Cómo comprueba el inquilino que el acta es la que firmó?**
Respuesta: Sube el archivo y la web calcula su huella en el navegador y la compara con la de los términos (`Garantias.tsx`). También comprueba el contrato de alquiler. Si no coincide, no lo deja depositar. El archivo no se sube a ningún lado.

**78. ¿Cómo le llega la garantía al inquilino?**
Respuesta: A mano: la inmobiliaria le pasa el número y su dirección, y él la busca en Garantías. Antes de depositar compara esa dirección, porque el contrato no se la hace firmar (N-01 en `docs/auditoria.md`).

**79. Si el público son extranjeros, ¿la web está en inglés?** ⚠️
Respuesta: No. Toda la web está en español (`lang="es-CR"`). Para nómadas digitales que no hablan español no hay versión.

**80. ¿Lo probó algún usuario real?** ⚠️
Respuesta: No. No hay pruebas con usuarios ni conversaciones registradas en el repo.

## 9. Escala, mainnet y operación

**81. ¿Cómo funciona el USDC de Circle en mainnet?** ⚠️
Respuesta: Circle puede congelar una cuenta o un contrato. Si congelara el contrato, se frenarían todas las garantías juntas. Contra eso no hay defensa en el código.

**82. ¿Hay KYC de las partes?** ⚠️
Respuesta: Sin investigar. El contrato no guarda datos personales y los archivos no dicen si hace falta KYC ni quién lo haría.

**83. ¿DepoVuelve tiene que inscribirse ante la SUGEF?** ⚠️
Respuesta: No está resuelto. La Ley 10961 alcanza a quien, como negocio, hace transferencias, custodia o administración de activos virtuales por cualquier medio. No tenemos las claves de la plata, pero cobramos una tarifa y operamos la web. Es la primera pregunta para un abogado.

**84. ¿Quién es el conciliador en la práctica?** ⚠️
Respuesta: La idea es una Casa de Justicia, que es gratuita, o un centro de conciliación. Si alguno tendría una cuenta de Stellar y firmaría las actas no está validado.

**85. ¿Quién es el árbitro y cuánto cobra?** ⚠️
Respuesta: Lo pactan las partes. Un centro de San José cobra desde USD 1.750 (tarifas CCA 2026), más que un depósito común. Hace falta un árbitro de equidad de tarifa baja, que todavía no buscamos.

**86. ¿Cuánto cuesta cada transacción en mainnet?** ⚠️
Respuesta: Sin investigar. Los archivos no tienen comisiones de red ni costos de almacenamiento por garantía.

**87. ¿Quién ejecuta las devoluciones por plazo y renueva el almacenamiento?** ⚠️
Respuesta: Cualquiera puede, pero nadie lo hace solo. No hay un proceso que llame a `devolver_sin_reclamo`, `liquidar_sin_laudo` o `extender` cuando vencen los plazos.

**88. ¿Qué falta para desplegar en mainnet?** ⚠️
Respuesta: Un dictamen legal, una auditoría externa, desplegar con `min_plazo` de 3 días, resolver N-01 y N-02 y definir tarifa y tesorería. Los scripts de hoy son solo para Testnet.

**89. ¿Qué pasa con los impuestos de la tarifa y del rendimiento?** ⚠️
Respuesta: Sin investigar. Lo único que hay es un supuesto: las cuentas de `docs/negocio.md` descuentan un IVA del 13 % de la tarifa, sin confirmarlo con un contador. Sobre el rendimiento no hay nada.

**90. ¿Aguanta muchas garantías?**
Respuesta: Un solo contrato guarda todas, con ids de 1 a `cantidad`, y cada garantía tiene su propia entrada. La web lee de a 40 y muestra hasta 1.000 movimientos de la historia.

## Lo que hay que resolver antes del pitch

| Grupo | Preguntas | Acción concreta |
| :-- | :-- | :-- |
| Validación con el mercado | 31, 32, 33, 61, 62, 65, 67, 80 | Diez llamadas a inmobiliarias: quién tuvo el último depósito y qué pasó. Después, dos inquilinos extranjeros. Las señales de que no funciona están en `docs/negocio.md`, sección 8. |
| Ley y prueba | 45, 46, 47, 48, 49, 50 | Pedir una consulta corta a un abogado costarricense o a un consultorio jurídico con cinco preguntas: si hay que inscribirse ante la SUGEF, cláusula arbitral en contrato de adhesión, arbitraje frente a vía judicial, valor de la huella como prueba y si USDC cuenta como dólares. |
| Conciliador y árbitro reales | 26, 44, 84, 85 | Llamar a una Casa de Justicia y a un centro de arbitraje. Preguntar si firmarían el acta con una cuenta y si hay arbitraje de equidad por menos de USD 50. Si no, en el pitch decir "conciliador privado" en vez de Casa de Justicia. |
| Regulación y mainnet | 81, 82, 83, 86, 89 | En el pitch decir "Testnet; regulación sin investigar". Después, armar una lista con Ley 10961, KYC, impuestos y poderes del emisor de USDC, y consultarla antes de mainnet. |
| Huecos del contrato | 23, 27, 54, 59 | Decidir en `docs/diseno.md`: que el propietario pueda reclamar si la administradora no lo hace, qué hacer con la prórroga automática de la ley y cómo leer el historial (una cuenta nueva no prueba nada). |
| Operación automática | 14, 60, 87 | Para mainnet, un proceso que ejecute los plazos vencidos y renueve el almacenamiento, y avisos al inquilino cuando le reclaman. |
| Confianza técnica | 4, 53, 57, 88 | Mostrar en vivo un intento rechazado. Decir que no hay auditoría y que el vault no se usa con plata real hasta tener una. |
| Producto para el público real | 20, 71, 75, 79 | Decir en el pitch que la entrada sin billetera y en inglés es el próximo paso; evaluar passkeys (como Pledge) y una rampa con SINPE ya confirmada sobre Stellar. |
| Estrategia y equipo | 25, 40, 64, 68 | Decidir el tope de un mes (contrato o web) y la relación con Trustless Work antes de presentar, y tener una frase sobre el equipo y la dedicación. |
