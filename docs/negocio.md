# Plan de negocio

Los precios son **supuestos nuestros** hasta validarlos en un piloto en Costa Rica. Cada supuesto
está marcado con **[S]**. Todavía no tenemos datos propios del mercado costarricense: el tamaño del
mercado y la proyección se van a calcular con lo que salga de las entrevistas de la sección 7.

## 1. Qué vendemos

A la inmobiliaria le vendemos **un depósito que no tiene que guardar ni defender**. El depósito
queda en un contrato de Stellar, en USDC, con reglas de devolución que firmaron las dos partes y
que se cumplen solas. Cada movimiento es público.

Nosotros nunca tenemos la plata ni las claves. El contrato no tiene administrador.

## 2. Quién participa y qué gana

| Parte | Qué pone | Qué gana |
| :-- | :-- | :-- |
| **Inmobiliaria** (paga) | La garantía en cada contrato que administra, y la tarifa | No custodia efectivo. Cierres de contrato con menos peleas. Un diferencial para captar propietarios e inquilinos |
| **Inquilino** | El depósito de siempre, en USDC | Ve su plata en todo momento (recibo en su wallet). Sin reclamo a tiempo vuelve el 100 %. Nunca paga la tarifa |
| **Propietario** | Las reglas, firmadas al inicio | El depósito existe y está bloqueado desde el primer día. Lo que se le debe lo cobra con prueba, sin juicio |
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

## 5. Competencia y alternativas

| Alternativa | Qué hace | Qué le falta |
| :-- | :-- | :-- |
| Efectivo al propietario | Lo habitual | El inquilino no ve la plata y depende de la buena voluntad del dueño |
| La inmobiliaria guarda el depósito | Común en administración | La inmobiliaria carga con el riesgo de custodia y queda en el medio de la pelea |
| Seguros y fianzas de alquiler | Cubren lo que el inquilino deja de pagar | No guardan el depósito: **es un complemento, no un competidor** |
| Escrow genérico en Stellar | Infraestructura de escrow por hitos | No trae las reglas de un alquiler (reclamo con prueba, plazos, mediación y árbitro) |

## 6. Cómo crecemos seguros

| Tema | Qué hacemos |
| :-- | :-- |
| Fondos reales | Auditoría externa y período de prueba con montos chicos antes de mainnet |
| Regulación | Dictamen de un abogado de Costa Rica antes de mainnet. Nada de admin ni de claves nuestras |
| Moneda | USDC de Circle, el mismo en Testnet y en mainnet |
| Entrada y salida de dólares | Rampas que lleven dólares bancarios a USDC en Stellar **[S: relevar opciones y comisiones en Costa Rica]** |
| Facilidad de uso | Wallets con passkeys y avisos de cada vencimiento |
| Rendimiento | Opcional por garantía, a elección de las partes y avisando el riesgo. Con interés real, recién en mainnet |

## 7. Qué tenemos que validar primero

| Pregunta | Cómo | Qué cambia si la respuesta es no |
| :-- | :-- | :-- |
| ¿Cuántos meses de depósito se piden hoy y en qué moneda? | Entrevistas a inmobiliarias | El tamaño del mercado |
| ¿Cuántos depósitos terminan en disputa o no vuelven? | Encuesta a inquilinos | El dolor y el mensaje |
| ¿La inmobiliaria pagaría USD 30, o lo traslada al propietario? | Entrevistas, piloto | El precio y quién paga |
| ¿El inquilino acepta usar una wallet? | Prueba con inquilinos | La necesidad de passkeys o de una rampa integrada |
| ¿Qué cuesta mediar y arbitrar un depósito? | Consulta a mediadores y centros de arbitraje | El valor del atajo que ofrecemos |
