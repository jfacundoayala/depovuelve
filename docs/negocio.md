# Plan de negocio

Los precios son **supuestos nuestros** hasta validarlos en un piloto en Costa Rica. Cada supuesto
está marcado con **[S]**. Todavía no tenemos datos propios del mercado costarricense: el tamaño del
mercado y la proyección se van a calcular con lo que salga de las entrevistas de la sección 8.

**En una frase:** con la tarifa sola, las cuentas de la sección 5 no dan para un negocio. Falta probar que
alguien quiere pagar por esto, y cuánto.

## 1. Qué vendemos

A la inmobiliaria le vendemos **un depósito que no tiene que guardar ni defender**. El depósito
queda en un contrato de Stellar, en USDC, con reglas de devolución que firmaron la inmobiliaria y el
inquilino, y que cualquiera puede ejecutar al vencer el plazo. Cada movimiento es público.

Nosotros nunca tenemos la plata ni las claves. El contrato no tiene administrador. Eso no alcanza para decir que la
ley de activos virtuales no nos toca: cobramos una tarifa y operamos la web. Ver [costa-rica.md](costa-rica.md#6-cripto-en-costa-rica).

## 2. Quién participa y qué gana

| Parte | Qué pone | Qué gana |
| :-- | :-- | :-- |
| **Inmobiliaria** (paga) | La garantía en cada contrato que administra, y la tarifa | No custodia efectivo **[S: no sabemos si hoy lo guarda ella o el propietario]**. Cierres de contrato con menos peleas. Un diferencial para captar propietarios e inquilinos |
| **Inquilino** | El depósito de siempre, en USDC | Ve su plata en todo momento (recibo en su billetera). Sin reclamo a tiempo vuelve el 100 %. Nunca paga la tarifa |
| **Propietario** | La cuenta donde cobra, que la inmobiliaria carga al crear. No firma en el contrato, salvo que alquile directo | El depósito existe y está bloqueado desde el primer día. Si el inquilino acepta el reclamo o no responde, cobra sin juicio |
| **Mediador y árbitro** | Su intervención, solo si hay disputa | Casos ordenados, con la huella de cada prueba, y una forma de ejecutar el acuerdo o el laudo en el acto |

## 3. Cliente ideal

**Inmobiliarias y administradoras de Costa Rica que alquilan en dólares.** Por qué ellas primero:

1. **Si el alquiler ya se pacta en dólares, USDC no le cambia la moneda a nadie.** Solo cambia
   quién guarda el depósito. **[S: medir qué parte de los contratos se firma en dólares]**
2. **Administran muchos contratos a la vez**: un cliente trae decenas de garantías.
3. **Muchos propietarios no viven en el inmueble y a veces ni en el país**: valoran ver el depósito
   sin depender de nadie. **[S, validar en entrevistas]**

Después: alquileres de temporada en dólares y propietarios que alquilan directo.

## 4. Cómo ganamos dinero

| Ingreso | Precio | Quién paga | Por qué así |
| :-- | :-- | :-- | :-- |
| **Tarifa por garantía** | USD 30 por garantía, una vez **[S]** | La inmobiliaria | Fija y escrita en el contrato, a la vista. Se cobra al crear con `approve` + `transfer_from`, queda retenida y pasa a la tesorería recién cuando el inquilino deposita. Si se cancela, vuelve |
| **Panel para inmobiliarias** | USD 50 por mes **[S]** | La inmobiliaria | Alertas de vencimientos, exportación de actas, reportes para propietarios. Es software, fuera de la cadena |

**Lo que no cobramos, a propósito:**
- **Nada del depósito del inquilino.** Ni un porcentaje ni un descuento.
- **Nada del rendimiento.** Si el depósito genera interés, es del inquilino.
- **Nada por las disputas.** El mediador y el árbitro cobran sus honorarios a las partes. Si
  cobráramos por disputa, tendríamos un incentivo a que haya disputas.

## 5. Costos y punto de equilibrio

Los precios de esta sección son cuentas; los gastos y los porcentajes de mercado son supuestos nuestros **[S]**.

**Qué deja una garantía.** Si los USD 30 incluyen un IVA del 13 % **[S]**, quedan USD 26,55. En un contrato de tres años son
unos **USD 8,85 por año**.

**Cuántas hacen falta para no perder:**

| Gastos fijos por mes **[S]** | Soporte por garantía **[S]** | Garantías nuevas por mes |
| --: | --: | --: |
| USD 1.000 | USD 3 | 43 |
| USD 2.000 | USD 3 | 85 |
| USD 3.000 | USD 5 | 140 |

**Cuántas podría haber.** 374.709 viviendas alquiladas × 5 a 20 % en dólares × 10 a 20 % con administradora × 2 a 5 % que
nos elige = entre 37 y 749 garantías. Si cambian cada dos años, son entre USD 560 y 11.200 **por año**. En el mejor caso
son unas 31 garantías nuevas por mes: no alcanza ni para el primer renglón de la tabla.

**Un cliente de 50 contratos**, con un tercio que se renueva por año: USD 500 de tarifas y USD 600 de panel. El panel, que
todavía no existe, pesa más que la tarifa.

**Gastos que todavía no están cotizados:** abogado, inscripción ante la SUGEF si corresponde, auditoría externa, control de
identidad, soporte, conseguir clientes, la renta de almacenamiento y quien ejecute los vencimientos. La comisión de
la red tampoco la medimos. Quien entra y sale de colones paga dos cruces y la diferencia de cambio.

**Contra la alternativa.** [Trustless Work cobra 0,3 %](https://www.trustlesswork.com/pricing) por liberación: USD 3 en un
depósito de 1.000, contra nuestros 30. Los USD 30 solo se justifican por el servicio, no por el contrato.

**El arbitraje no cierra.** Un centro de San José cobra
[desde USD 1.750](https://camara-comercio.com/wp-content/uploads/2026/10/00-tarifas-arbitraje-nacional-cca-2026.pdf). Nadie lo
paga por un desacuerdo de USD 300, y si el árbitro no actúa todo vuelve al inquilino, que ganaría con solo disputar.
Hace falta un árbitro de equidad de tarifa baja, o que casi todo se cierre en la conciliación gratuita.

**Por dónde podría cerrar:** como función dentro de un programa de administración de alquileres, o como servicio para
resolver desacuerdos con un cobro que se repita.

## 6. Competencia y alternativas

| Alternativa | Qué hace | Qué le falta |
| :-- | :-- | :-- |
| Efectivo al propietario | Lo habitual | El inquilino no ve la plata y depende de la buena voluntad del dueño |
| La inmobiliaria guarda el depósito | Común en administración | La inmobiliaria carga con el riesgo de custodia y queda en el medio de la pelea |
| Seguros y fianzas de alquiler | Cubren lo que el inquilino deja de pagar | No guardan el depósito: **es un complemento, no un competidor** |
| Escrow genérico en Stellar | Infraestructura de escrow por hitos | No trae las reglas de un alquiler (reclamo con prueba, plazos, mediación y árbitro) |

## 7. Cómo crecemos seguros

| Tema | Qué hacemos |
| :-- | :-- |
| Fondos reales | Auditoría externa y período de prueba con montos chicos antes de mainnet |
| Regulación | Dictamen de un abogado de Costa Rica antes de mainnet. Nada de admin ni de claves nuestras |
| Moneda | USDC de Circle. El de Testnet es de prueba y no tiene valor; en mainnet sería el real |
| Entrada y salida de dólares | Rampas que lleven dólares bancarios a USDC en Stellar **[S: relevar opciones y comisiones en Costa Rica]** |
| Facilidad de uso | Billeteras con passkeys y avisos de cada vencimiento |
| Rendimiento | Opcional por garantía, a elección de las partes y avisando el riesgo. Con interés real, recién en mainnet |

## 8. Qué tenemos que validar primero

En este orden. Si fallan las dos primeras, el resto no importa.

| Lo que damos por cierto | Prueba barata | Señal de que no es así |
| :-- | :-- | :-- |
| La inmobiliaria guarda el depósito y quiere dejar de hacerlo | 10 llamadas: «¿quién tuvo el último depósito y qué pasó?», sin mostrar el producto | Menos de 3 de 10 lo guardan |
| Se puede operar sin inscribirse, o inscribirse cuesta poco | Una consulta con un abogado, con el art. 15 quater en la mano | Hay que inscribirse y cuesta más de lo que entra |
| Alguien paga USD 30 | Ofrecer un piloto con una carta de intención firmada | Nadie firma |
| Alguien resuelve un desacuerdo de USD 300 por menos de USD 50 | Pedir precio a tres centros y preguntar en una Casa de Justicia si firmarían | Nadie baja de USD 200 |
| El inquilino puede pasar a USDC y volver | Cinco personas hacen el camino completo; medir costo, tiempo y cuántas abandonan | Cuesta más del 3 % o abandonan más de dos |

**La pregunta que todavía no tiene respuesta:** ¿por qué quien hoy tiene la plata la soltaría y además pagaría? Pierde
liquidez y poder para negociar. Los motivos posibles son conseguir inquilinos más rápido, evitarse peleas o que una
ley lo obligue. Ninguno está probado.
