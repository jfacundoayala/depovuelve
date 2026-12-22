# DepoVuelve frente a la competencia

Investigación del 7/12/2026 con Stellar Raven (directorio de Scout y Lumen Loop, hackatones de
DoraHacks y postulaciones al SCF), agentes web y verificación a mano de las fuentes clave.
Lo que no se pudo confirmar dice **sin verificar**.

## 1. Quién más guarda depósitos en Stellar

| Proyecto | País | Qué hace | Estado | Fuente |
| :-- | :-- | :-- | :-- | :-- |
| **Trustless Work**, caso "Security Deposits" | Costa Rica | Escrow sin custodia con devolución por defecto. La plataforma crea el escrow, marca el fin, ejecuta el pago y **resuelve la disputa** | Infraestructura en vivo; V2 en beta en Testnet | [Trustless Work](https://www.trustlesswork.com/escrow-times/use-case-security-deposits) (verificado) |
| **SafeTrust** | Costa Rica (org `safetrustcr`) | Escrow P2P para depósitos de reservas: hoteles, alquiler vacacional y "P2P property rentals", sobre la API de Trustless Work | MVP en Testnet, 908 commits, 152 forks (repo de contribuciones abiertas) | [GitHub](https://github.com/safetrustcr/dApp-SafeTrust) (verificado) |
| **BeTrusty** | Argentina | Alquileres temporarios amueblados (1 a 12 meses) sin garante, cobro en USD o cripto; integración con Trustless Work para el depósito | En vivo como inmobiliaria: más de 800 propiedades, casi todas en Argentina. Postuló "Rental deposits on Stellar mainnet" al SCF #45 (resultado sin publicar) | [betrusty.io](https://www.betrusty.io/en) (verificado), [repo](https://github.com/BeTrusty/betrustless), Lumen Loop |
| **Blendlord** | — | Depósito en USDC que rinde en Blend, con cascada de descuentos al cierre. El inquilino elige cuánto invertir, hasta el 80 % | Prototipo, HackMeridian 2026, sin premio | [GitHub](https://github.com/ddortabencomo/yield-bearing-rental-deposit) |
| **Pledge** | — | Depósito que rinde (Blend/DeFindex), sobre Trustless Work, con passkeys y una regla para Portugal | Prototipo, HackMeridian 2026, sin premio | [GitHub](https://github.com/jzelada97/Pledge) |
| **Mica** | México | Protección de arrendamiento y cobranza; tiene una API de escrow en Stellar | Negocio en vivo; SCF #16, USD 138.700 | [mica.rent](https://mica.rent), Lumen Loop |
| **Caushun**, Deposhield, RentVault | Nigeria / genéricos | Depósito en escrow con fotos y arbitraje | Prototipos | Sin enlace verificado. Resumen en [costa-rica.md](costa-rica.md#5-soluciones-que-ya-existen) |

Otros que aparecen pero no son competencia directa: Pacta (escrow de turismo médico, ganó en
Estambul), Stellar Rent (reservas tipo Airbnb), AlquilaChain (ideatón de Chile).

**Lo que dice esto:**

1. El escrow de depósitos **ya no es una idea nueva** en Stellar. Lo que casi no hay es uno pensado
   para la ley de un país.
2. Los dos proyectos de Costa Rica están cerca. Trustless Work publica un caso de depósitos de garantía;
   SafeTrust apunta sobre todo a **reservas y alquiler vacacional**, aunque también nombra alquileres entre
   personas. En ninguno encontramos reglas pensadas para la vivienda de la Ley 7527.
3. En el caso publicado por Trustless Work **la plataforma resuelve la disputa** (no verificamos si se puede
   asignar a un tercero). Es rápido, pero es juez y
   parte si la plataforma es la inmobiliaria. En DepoVuelve decide un tercero que pactan las
   partes, con la conciliación y el arbitraje de la Ley 7727.
4. El rendimiento sobre el depósito ya lo prueban Blendlord y Pledge. DepoVuelve también lo tiene, con su
   vault, pero no es su diferencia.

## 2. Lo que agregamos después de comparar (7/12/2026)

1. **Reclamo por rubro.** En Costa Rica lo que se descuenta en la práctica es renta y servicios
   impagos (AyA, ICE o CNFL) y daños más allá del desgaste normal. Separar el reclamo por rubro,
   cada uno con su prueba, lo muestra en la cadena.
2. **Acta de entrada.** Sin estado inicial no se puede probar un daño. Es una huella más en los
   términos, y la web deja que el inquilino compruebe que es la que firmó.
3. **Historial.** BeTrusty vende "sin garante" gracias a la reputación; un historial de
   devoluciones limpias sirve para el próximo alquiler y para el extranjero sin fiador.
4. **Build verificado (SEP-55).** Hecho desde la v3.0.0: los contratos figuran verificados en Stellar Expert.

## 3. El problema en Costa Rica: lo nuevo

- **Hogares que alquilan:** 361.847 según el INEC citado por Ecija (5/5/2026; sin enlace verificado para esta cifra) y
  374.709 según CRHoy con la ENAHO 2026 (enlace en [costa-rica.md](costa-rica.md#3-cuánta-gente-lo-vive)); NCR
  Noticias habla de más de 340.000 (sin enlace verificado). Las cifras varían según el año
  de la encuesta.
- **Un abuso frecuente**, según NCR Noticias (12/11/2025; sin enlace verificado): cobrar desgaste normal como pintura,
  cobrar recibos que el inquilino ya pagó o no devolver nada, porque el art. 59 dice que la
  garantía responde por "todas las demás obligaciones".
- **Expediente 25.288:** presentado el 10/11/2025 (texto y nota en [costa-rica.md](costa-rica.md#2-qué-dice-la-ley)). Propone un tope de un mes y
  convierte la retención sin causa en retención indebida (art. 223 del Código Penal), con un
  aviso previo de cinco días hábiles del Ministerio Público. Los 15 días están en la exposición de motivos, no en
  el articulado. **No encontramos avance en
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
BeTrusty. Gana si es **el depósito de vivienda pensado para la Ley 7527 y la Ley 7727**:

- devolución si nadie reclama en el plazo firmado, 15 días por defecto;
- solo se descuenta lo que se reclama con prueba;
- un tercero neutral decide, nunca la plataforma;
- los plazos de la disputa suman como máximo un año;
- y cualquiera puede ver la plata.

El reclamo por rubro y el acta de entrada ya están hechos. Lo que más falta es hablar con inmobiliarias, para saber
quién guarda hoy el depósito y quién pagaría, y un árbitro que cueste menos que el depósito. En precio no competimos:
[Trustless Work cobra 0,3 %](https://www.trustlesswork.com/pricing) por liberación, USD 3 en un depósito de 1.000.
