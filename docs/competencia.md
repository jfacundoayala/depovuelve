# DepoVuelve frente a la competencia y a Fidedigno

Investigación del 7/12/2026 con Stellar Raven (directorio de Scout y Lumen Loop, hackatones de
DoraHacks y postulaciones al SCF), agentes web y verificación a mano de las fuentes clave.
Lo que no se pudo confirmar dice **sin verificar**.

## 1. Quién más guarda depósitos en Stellar

| Proyecto | País | Qué hace | Estado | Fuente |
| :-- | :-- | :-- | :-- | :-- |
| **Trustless Work**, caso "Security Deposits" | Costa Rica | Escrow sin custodia con devolución por defecto. La plataforma crea el escrow, marca el fin, ejecuta el pago y **resuelve la disputa** | Infraestructura en vivo; V2 en beta en Testnet | [Trustless Work](https://www.trustlesswork.com/escrow-times/use-case-security-deposits) (verificado) |
| **SafeTrust** | Costa Rica (org `safetrustcr`) | Escrow P2P para depósitos de reservas: hoteles, alquiler vacacional y "P2P property rentals", sobre la API de Trustless Work | MVP en Testnet, 883 commits, 150 forks (repo de contribuciones abiertas) | [GitHub](https://github.com/safetrustcr/dApp-SafeTrust) (verificado) |
| **BeTrusty** | Argentina | Alquileres temporarios amueblados (1 a 12 meses) sin garante, cobro en USD o cripto; integración con Trustless Work para el depósito | En vivo como inmobiliaria: más de 800 propiedades, casi todas en Argentina. Postuló "Rental deposits on Stellar mainnet" al SCF #45 (resultado sin publicar) | [betrusty.io](https://www.betrusty.io/en) (verificado), [repo](https://github.com/BeTrusty/betrustless), Lumen Loop |
| **Blendlord** | — | Depósito en USDC que rinde en Blend, con cascada de descuentos al cierre | Prototipo, HackMeridian 2026, sin premio | [GitHub](https://github.com/ddortabencomo/yield-bearing-rental-deposit) |
| **Pledge** | — | Depósito que rinde (Blend/DeFindex), con passkeys para no usar billetera | Prototipo, HackMeridian 2026, sin premio | [GitHub](https://github.com/jzelada97/Pledge) |
| **Mica** | México | Protección de arrendamiento y cobranza; tiene una API de escrow en Stellar | Negocio en vivo; SCF #16, USD 138.700 | [mica.rent](https://mica.rent), Lumen Loop |
| **Caushun**, Deposhield, RentVault | Nigeria / genéricos | Depósito en escrow con fotos y arbitraje | Prototipos | `docs/costa-rica.md` |

Otros que aparecen pero no son competencia directa: Pacta (escrow de turismo médico, ganó en
Estambul), Stellar Rent (reservas tipo Airbnb), AlquilaChain (ideatón de Chile).

**Lo que dice esto:**

1. El escrow de depósitos **ya no es una idea nueva** en Stellar. Lo que falta es uno que siga
   la ley de un país.
2. Los dos proyectos de Costa Rica (Trustless Work y SafeTrust) apuntan a **reservas y alquiler
   vacacional**, no al alquiler de vivienda de la Ley 7527.
3. En el modelo de Trustless Work **la plataforma resuelve la disputa**. Es rápido, pero es juez y
   parte si la plataforma es la inmobiliaria. En DepoVuelve decide un tercero que pactan las
   partes, con la conciliación y el arbitraje de la Ley 7727.
4. El rendimiento sobre el depósito ya lo prueban Blendlord y Pledge. DepoVuelve tiene la bóveda,
   pero no es su diferencia.

## 2. Fidedigno y DepoVuelve

Fidedigno es la versión para Perú (Stellar Codember 2026, en soles, contrato verificado). DepoVuelve
nació de la misma idea y ahora apunta a Costa Rica.

| | Fidedigno (Perú) | DepoVuelve (Costa Rica) |
| :-- | :-- | :-- |
| Moneda | PEN de prueba; en mainnet, PEN de Anclap | USDC de Circle; la web muestra colones |
| Quién paga | La administradora, tarifa fija fuera del contrato | La inmobiliaria, tarifa cobrada por el contrato (`approve` + `transfer_from`) |
| Tope | El contrato rechaza más de tres rentas | Sugiere un mes; el contrato no lo limita |
| Fin anticipado y prórroga | Dos firmas sobre la misma acta | No hay |
| Reclamo | Por rubro (renta, servicios, daños, limpieza), cada uno con su prueba | Igual, desde el 7/12 |
| Acta de entrada | Huella del acta por ambiente | Huella del acta, que el inquilino firma al depositar (desde el 7/12) |
| Disputa | Conciliación del MINJUS o laudo | Conciliación (acta) o laudo, según la Ley 7727 |
| Recibo | No hay | rDEPO: token que solo el contrato acuña, no transferible |
| Rendimiento | No | Bóveda opcional, cero en Testnet |
| Historial | Historial público por cuenta | Igual, para inquilino e inmobiliaria, las cuentas que firman (desde el 7/12) |
| Transparencia | Pantallas por rol | Página con saldo, totales y cada movimiento |
| Build verificado (SEP-55) | Sí | Workflow listo; falta publicar la etiqueta y desplegar su wasm |
| `stellar.toml` (SEP-1) | Sí, en su dominio de Vercel | No: GitHub Pages no sirve la raíz del dominio |
| Pruebas del contrato | 51 | 39 |

**Qué trajimos de Fidedigno** (7/12/2026):

1. **Reclamo por rubro.** En Costa Rica lo que se descuenta en la práctica es renta y servicios
   impagos (AyA, ICE o CNFL) y daños más allá del desgaste normal. Separar el reclamo por rubro
   lo muestra en la cadena. Hecho, con un contrato nuevo en Testnet.
2. **Acta de entrada.** Sin estado inicial no se puede probar un daño. Es una huella más en
   los términos, y la web deja que el inquilino compruebe que es la que firmó. Hecho.
3. **Historial del inquilino.** BeTrusty vende "sin garante" gracias a la reputación; un
   historial de devoluciones limpias sirve para el próximo alquiler y para el extranjero sin
   fiador. Hecho.
4. **Build verificado.** Está el workflow; se completa al publicar una etiqueta y desplegar
   el wasm del release. El `stellar.toml` necesita un dominio propio.

## 3. El problema en Costa Rica: lo nuevo

- **Hogares que alquilan:** 361.847 según el INEC citado por Ecija (5/5/2026) y 374.709 según
  CRHoy con la ENAHO 2026; NCR Noticias habla de más de 340.000. Las cifras varían según el año
  de la encuesta.
- **El abuso más común**, según NCR Noticias (12/11/2025): cobrar desgaste normal como pintura,
  cobrar recibos que el inquilino ya pagó o no devolver nada, porque el art. 59 dice que la
  garantía responde por "todas las demás obligaciones".
- **Expediente 25.288:** presentado el 12/11/2025. Además de los 15 días y el tope de un mes,
  convierte la retención sin causa en retención indebida (art. 223 del Código Penal), con un
  aviso previo de cinco días hábiles del Ministerio Público. **No encontramos avance en
  comisión ni dictamen**: estado sin verificar.
- **Alquileres en alza:** el Colegio de Ciencias Económicas mide un alza de 3,67 % entre mayo
  de 2023 y mayo de 2026 con inflación negativa ([Delfino, 7/2026](https://delfino.cr/2026/07/colegio-de-ciencias-economicas-senala-aumento-sostenido-en-alquileres-de-vivienda)).
- **Precios por zona:** las cifras que encontramos son de corredores (por ejemplo, USD 2.100 a
  2.600 en Escazú y Santa Ana), no de una fuente pública. **Sin verificar.**
- **Dos meses para extranjeros:** lo repiten guías de alquiler; **sin verificar** en fuente
  primaria.
- **Riesgo de tipo de cambio:** el colón está fuerte y afecta los alquileres en dólares pagados
  en colones ([Ecija, 5/5/2026](https://www.ecija.com/actualidad-insights/tipo-de-cambio-bajo-impacta-alquileres-de-vivienda-en-dolares-pagados-en-colones-que-pueden-hacer-los-propietarios)).
  Un depósito en USDC protege a quien cobra en dólares, pero el inquilino que gana en colones
  puede recibir menos colones de los que puso. La web debe decirlo.
- **Rampas:** para pasar de colones a USDC se usan exchanges con SINPE (Lulubit, Bitso y otros).
  No hay un ancla de colones en el directorio de Stellar.

## 4. Conclusión para el pitch

DepoVuelve no gana por ser "un escrow de depósitos": ya existen Trustless Work, SafeTrust y
BeTrusty. Gana si es **el depósito de vivienda que cumple la Ley 7527 y la Ley 7727**:

- devolución en 15 días si nadie reclama, como pide el 25.288;
- solo se descuenta lo que se reclama con prueba;
- un tercero neutral decide, nunca la plataforma;
- todo termina antes del año de prescripción;
- y cualquiera puede ver la plata.

Lo que más falta para sostenerlo: reclamo por rubro, acta de entrada y una conversación real con
dos o tres corredores de Escazú o Santa Ana para saber quién pagaría la tarifa.
