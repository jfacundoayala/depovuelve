# Plan de negocio

Versión del 6/12/2026. Los precios y los volúmenes son **supuestos nuestros** hasta validarlos en el
piloto. Cada supuesto está marcado con **[S]** y muestra la cuenta, para que se pueda corregir
cuando tengamos datos.

## 1. Qué vendemos

A la inmobiliaria le vendemos **un depósito que no tiene que guardar ni defender**. El depósito
queda en un contrato de Stellar, en USDC, con reglas de devolución que firmaron las dos partes y
que se cumplen solas. Cada movimiento es público.

Nosotros nunca tenemos la plata ni las claves. El contrato no tiene administrador.

## 2. Quién participa y qué gana

| Parte | Qué pone | Qué gana |
| :-- | :-- | :-- |
| **Inmobiliaria** (paga) | La garantía en cada contrato que administra, y la tarifa | No custodia efectivo. Cierres de contrato con menos peleas. Un diferencial para captar propietarios e inquilinos en el segmento en dólares |
| **Inquilino** | El depósito de siempre, en USDC | Ve su plata en todo momento (recibo en su wallet). Sin reclamo a tiempo vuelve el 100 %. Nunca paga la tarifa |
| **Propietario** | Las reglas, firmadas al inicio | El depósito existe y está bloqueado desde el primer día. Lo que se le debe lo cobra con prueba, sin juicio |
| **Mediador y árbitro** | Su intervención, solo si hay disputa | Casos ordenados, con la huella de cada prueba, y una forma de ejecutar el acuerdo o el laudo en el acto |

## 3. Cliente ideal

**Inmobiliarias de CABA que administran alquileres en dólares**: Palermo, Belgrano, Núñez,
Recoleta, Puerto Madero. Son el AMBA premium, donde se concentra el 31,4 % de los avisos en dólares
del país, con una mediana de USD 2.500 por mes
([Roomix, julio de 2026](https://roomix.ai/blog/alquileres-dolares-vs-pesos-argentina-2026)).

Por qué ellas primero:
1. **Ya cobran el depósito en dólares.** USDC no les cambia la moneda.
2. **Administran muchos contratos a la vez**: un cliente trae decenas de garantías.
3. **Muchos propietarios del segmento no viven en el inmueble y a veces ni en el país**: valoran
   ver el depósito sin depender de nadie. **[S, validar en entrevistas]**

Después: inmobiliarias de temporarios en dólares, propietarios directos y, más adelante, contratos
en pesos con depósito en dólares.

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

El ancla del precio: USD 30 es el 1,2 % de un depósito de USD 2.500, una sola vez por un contrato
de dos años. **[S: comparar con lo que hoy cobra una inmobiliaria por administrar y con el costo de
una mediación]**

## 5. Tamaño del mercado (la cuenta, para corregir con datos)

| Paso | Valor | Fuente |
| :-- | :-- | :-- |
| Personas que alquilan en CABA | 1.077.111 | Censo 2022, según [TN](https://tn.com.ar/economia/2023/11/22/censo-2022-cuantos-argentinos-tienen-vivienda-propia-y-cuantos-son-inquilinos/) |
| Hogares inquilinos, a 2,4 personas por hogar | ~450.000 | **[S]** |
| Contratos en dólares | 10 % → ~45.000 | El 90 % se firma en pesos ([Infobae, 1/2025](https://www.infobae.com/economia/2025/01/10/el-90-de-los-contratos-de-alquiler-se-acuerdan-en-pesos-aunque-la-normativa-actual-permite-hacerlo-en-dolares/)) |
| Contratos nuevos por año (duran ~2 años) | ~22.500 | **[S]** |
| Ingreso posible por tarifa | ~USD 675.000 por año | 22.500 × USD 30 |
| Depósitos que se podrían custodiar | ~USD 112 millones | 45.000 × USD 2.500 **[S: un mes de depósito]** |

Es un mercado de nicho para empezar. El tamaño real aparece si el producto sale del segmento en
dólares: depósitos de contratos en pesos guardados en dólares, otras ciudades y otros países con el
mismo problema (Perú ya lo tiene resuelto en [Fidedigno](https://github.com/jfacundoayala/fidedigno)).

## 6. Proyección a 3 años **[S]**

| Año | Inmobiliarias | Garantías | Tarifas | Panel | Total | USDC custodiado |
| :-- | --: | --: | --: | --: | --: | --: |
| 1. Piloto CABA | 5 | 200 | USD 6.000 | USD 3.000 | USD 9.000 | USD 0,5 M |
| 2. CABA premium | 30 | 1.500 | USD 45.000 | USD 18.000 | USD 63.000 | USD 3,75 M |
| 3. AMBA y temporarios | 100 | 6.000 | USD 180.000 | USD 60.000 | USD 240.000 | USD 15 M |

Supuestos: 40 garantías por inmobiliaria por año, el panel lo toma la mitad de las inmobiliarias y
el depósito promedio es de USD 2.500.

## 7. Competencia y alternativas

| Alternativa | Qué hace | Qué le falta |
| :-- | :-- | :-- |
| Efectivo al propietario | Lo habitual | El inquilino no ve la plata y depende de la buena voluntad del dueño |
| La inmobiliaria guarda el depósito | Común en administración | La inmobiliaria carga con el riesgo de custodia y queda en el medio de la pelea |
| Garantías y seguros de caución (Finaer, Hoggax y otras) | Reemplazan al garante y cubren impagos | No guardan el depósito: **es un complemento, no un competidor**. **[S: confirmar que ninguna lo custodia]** |
| Escrow genérico en Stellar ([Trustless Work](https://www.trustlesswork.com/)) | Infraestructura de escrow por hitos | No trae las reglas del alquiler argentino. Podría ser infraestructura nuestra en el futuro |
| Esquemas de protección del Reino Unido ([DPS](https://www.depositprotection.com/about-us)) | Custodian el depósito y resuelven disputas | Son empresas con licencia del Estado. Nuestro custodio es un contrato sin dueño |

## 8. Cómo llegamos al mercado

1. **Diez entrevistas a inmobiliarias** de Palermo y Belgrano, y veinte a inquilinos en dólares,
   antes de escribir más código. Preguntas en la sección 10.
2. **Piloto con cinco inmobiliarias**, sin tarifa los primeros tres meses, a cambio de datos.
3. **Cláusula modelo** que la inmobiliaria suma a su contrato de alquiler: remite a la garantía,
   a un mediador del registro y a un árbitro con tarifa fija. Revisada por un abogado.
4. **Alianza con mediadores y un centro de arbitraje** con plazos y honorarios publicados.
5. **Integración con el software de gestión** que ya usan las inmobiliarias. **[S: relevar cuál]**

## 9. Cómo crecemos seguros

| Tema | Qué hacemos |
| :-- | :-- |
| Fondos reales | Auditoría externa y período de prueba con montos chicos antes de mainnet |
| Regulación | Dictamen de un abogado sobre la RG CNV 1172/2026 y la exclusión de protocolos descentralizados. Nada de admin ni de claves nuestras |
| Moneda | USDC de Circle, el mismo en Testnet y en mainnet |
| Entrada y salida de dólares | Rampas que lleven pesos o dólares bancarios a USDC en Stellar **[S: relevar comisiones de cada una]** |
| Facilidad de uso | Wallets con passkeys y avisos por WhatsApp de cada vencimiento |
| Rendimiento | Recién en mainnet, con Blend, opcional por garantía y avisando el riesgo |

## 10. Qué tenemos que validar primero

| Pregunta | Cómo | Qué cambia si la respuesta es no |
| :-- | :-- | :-- |
| ¿Cuántos meses de depósito se piden hoy en dólares? | Entrevistas a inmobiliarias | El tamaño del mercado |
| ¿Cuántos depósitos terminan en disputa o no vuelven? | Encuesta a inquilinos | El dolor y el mensaje |
| ¿La inmobiliaria pagaría USD 30, o lo traslada al propietario? | Entrevistas, piloto | El precio y quién paga |
| ¿El inquilino acepta usar una wallet? | Prueba con 20 inquilinos | La necesidad de passkeys o de una rampa integrada |
| ¿Qué cuesta mediar y arbitrar un depósito de USD 2.500? | Consulta a mediadores y centros | El valor del atajo que ofrecemos |
