# Tesis: el depósito del alquiler, en dólares y con reglas que se cumplen solas

Versión del 6/12/2026. Cada dato lleva su fuente. Lo que todavía es una hipótesis está marcado
como **[hipótesis]** y se valida en las entrevistas del piloto (ver [negocio.md](negocio.md)).

## 1. El problema en una línea

El depósito del alquiler es plata del inquilino que queda en manos del propietario durante años,
y desde diciembre de 2023 la ley ya no dice cómo ni cuándo se devuelve.

## 2. Qué cambió en la ley

- **Antes (Ley 27.551, 2020):** el depósito no podía superar un mes de alquiler por año y se
  devolvía al terminar, al valor del último mes (según el texto compilado por la
  [Suprema Corte de Buenos Aires](https://www.scba.gov.ar/includes/descarga.asp?id=46466&n=Bibliotecas_Actualidad_01_Ley%20de%20Alquileres_Actualizado%20Abril%202024.pdf)).
  **[verificar en InfoLEG]**
- **Ahora (DNU 70/2023, art. 255, que reemplaza el art. 1196 del Código Civil y Comercial):** las
  partes "pueden determinar libremente las cantidades y moneda entregadas en concepto de fianza o
  depósito en garantía, y la forma en que serán devueltas al finalizar la locación"
  ([texto oficial](https://www.argentina.gob.ar/normativa/nacional/decreto-70-2023-395521/texto)).

**Consecuencia:** no hay tope, no hay moneda obligatoria y, sobre todo, **no hay una regla de
devolución por defecto**. Lo que no esté escrito queda librado a la buena voluntad de quien tiene
la plata, o a un juicio.

## 3. Por qué duele

1. **La plata la tiene una sola de las partes.** El inquilino no puede ver si el depósito existe,
   si se gastó o si va a volver. El propietario, en cambio, decide cuánto descuenta.
2. **La moneda es motivo de pelea.** La Sala F de la Cámara Civil ordenó devolver un depósito de
   USD 11.000 que se había pactado en dólares y se pagó en pesos, después de años de disputa
   ([Infobae, 15/8/2025](https://www.infobae.com/judiciales/2025/08/15/pago-el-deposito-del-alquiler-en-pesos-y-ahora-la-justicia-ordeno-que-se-lo-devuelvan-en-dolares/)).
   Era un alquiler comercial, pero muestra cuánto puede durar un conflicto por un depósito.
3. **Reclamar cuesta más que lo reclamado.** El camino es una carta documento, la mediación
   previa obligatoria ([Ley 26.589](https://www.argentina.gob.ar/normativa/nacional/ley-26589-166999/texto),
   en la justicia nacional de CABA) y después un juicio. Para un depósito de un mes, casi nadie llega al final.
   **[hipótesis: medir el costo real de mediar y de demandar por USD 2.500]**
4. **El propietario también desconfía.** Quiere poder cobrar un daño real sin pelear meses, y hoy
   su única herramienta es retener la plata.

No encontramos una estadística pública de depósitos no devueltos en Argentina. Es el dato que más
falta y lo vamos a levantar con encuestas a inquilinos e inmobiliarias. **[hipótesis]**

## 4. Para quién, primero

**Alquileres en dólares de CABA.**

- En CABA alquila el 34,8 % de la población, 1.077.111 personas (Censo 2022, según
  [TN](https://tn.com.ar/economia/2023/11/22/censo-2022-cuantos-argentinos-tienen-vivienda-propia-y-cuantos-son-inquilinos/)).
- El 90 % de los contratos se firman en pesos
  ([Infobae, 10/1/2025](https://www.infobae.com/economia/2025/01/10/el-90-de-los-contratos-de-alquiler-se-acuerdan-en-pesos-aunque-la-normativa-actual-permite-hacerlo-en-dolares/)),
  pero el 31,4 % de los avisos del país está en dólares, concentrados en el AMBA premium, con una
  mediana de USD 2.500 por mes ([Roomix, julio de 2026](https://roomix.ai/blog/alquileres-dolares-vs-pesos-argentina-2026)).
- En ese segmento **el depósito ya se pacta en dólares**. Pasarlo a USDC no le cambia la moneda a
  nadie. Solo cambia quién lo tiene: deja de tenerlo el propietario y pasa a guardarlo un contrato.

El cliente que paga es **la inmobiliaria** que administra esos alquileres (ver [negocio.md](negocio.md)).

## 5. La solución

Un contrato de Stellar guarda el depósito en USDC. Funciona como una **caja de seguridad con
reglas escritas**:

- La inmobiliaria crea la garantía con los términos del contrato de alquiler.
- El inquilino autoriza el monto exacto y deposita. Recibe un **recibo** en su wallet.
- La plata no la puede mover nadie por fuera de las reglas. Ni el propietario, ni la inmobiliaria,
  ni quien escribió el código: el contrato no tiene administrador.
- Al terminar el alquiler:
  - si nadie reclama a tiempo, **vuelve el 100 %**, y lo puede ejecutar cualquiera;
  - si hay reclamo, tiene que traer la huella de una prueba, y **lo no reclamado vuelve en el acto**;
  - si las partes se ponen de acuerdo, firman el reparto;
  - si no, se pasa por **mediación** (obligatoria antes de demandar) y, si no hay acuerdo, decide
    un **árbitro** pactado en el contrato (contrato de arbitraje, art. 1649 del Código Civil y
    Comercial). Si el árbitro no decide a tiempo, vuelve al inquilino.

**Cada estado tiene una salida por defecto: nadie traba la plata quedándose callado.**

## 6. Por qué el dinero se mueve así

| Principio | Regla en el contrato |
| :-- | :-- |
| La plata es del inquilino hasta que se pruebe lo contrario | Sin reclamo a tiempo, vuelve el 100 %. Si el árbitro no decide, también |
| Quien reclama prueba | El reclamo necesita la huella SHA-256 de la prueba (fotos, facturas, acta) |
| Solo se traba lo discutido | Lo no reclamado vuelve en el mismo momento del reclamo |
| El silencio no traba | Si el inquilino no responde, el reclamo queda firme; si nadie reclama, se devuelve |
| Primero el acuerdo, después un tercero | Acuerdo firmado por los dos → mediación → árbitro, en ese orden |
| Nadie cobra de más | `approve` por el monto exacto; el contrato no puede cobrar más ni dos veces |
| Todo a la vista | Cada movimiento es un evento público y la web de transparencia lo muestra |

## 7. Por qué en una blockchain

| Pregunta | Respuesta |
| :-- | :-- |
| ¿Quién desconfía de quién? | El inquilino desconfía de que vuelva la plata; el propietario, de poder cobrar un daño |
| ¿Por qué no un banco o una cuenta de la inmobiliaria? | Porque el que guarda la plata sigue siendo una parte con intereses propios, y sus reglas no son públicas |
| ¿Qué aporta Stellar? | Dólares digitales (USDC de Circle) con comisiones de centavos, contratos sin administrador y un registro público de cada movimiento |
| ¿Qué pasa si nadie hace nada? | El contrato tiene una salida por defecto en cada estado |

## 8. Antecedente: el Reino Unido lo hizo obligatorio

En Inglaterra, los depósitos de alquiler se protegen en esquemas autorizados por el gobierno. El
más grande, The Deposit Protection Service, dice ser "the original Government authorised Custodial
scheme" y haber protegido más de 7,2 millones de depósitos desde 2007
([DPS](https://www.depositprotection.com/about-us)).

La idea no es nueva: un tercero neutral guarda el depósito y resuelve las disputas. Lo nuevo es que
ese tercero sea un contrato que nadie controla, en vez de una empresa.

## 9. Riesgos y cómo los encaramos

| Riesgo | Cómo lo encaramos |
| :-- | :-- |
| **Regulatorio (PSAV).** La CNV registra a quien custodia activos virtuales por cuenta de terceros | La RG CNV 1172/2026 excluye a los "protocolos descentralizados [...] siempre que no exista una persona [...] que, ejerciendo control o influencia suficiente sobre su funcionamiento, preste servicios comprendidos en la definición de PSAV" ([Boletín Oficial, 15/10/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/348986/20261015)). Por eso el contrato no tiene admin, ni upgrade, ni claves nuestras, y la tarifa es fija. **Hace falta el dictamen de un abogado antes de mainnet** |
| **Validez legal del reparto** | El contrato de alquiler incluye una cláusula que remite a esta garantía, a la mediación y al árbitro. El acta de mediación y el laudo quedan con su huella en la cadena |
| **Usabilidad** | Wallets con passkeys, guía paso a paso, y rampas para pasar de pesos o dólares a USDC (MoneyGram, anclas) **[verificar rampas en Argentina]** |
| **Rendimiento** | Si el depósito genera interés (Blend en mainnet), el interés y el riesgo son del inquilino, y se avisa al firmar |
| **Errores del contrato** | Tests de cada regla, tests de intrusos, auditoría externa antes de mainnet |

## 10. Qué no hacemos

- No cobramos alquileres ni expensas.
- No reemplazamos la garantía propietaria ni el seguro de caución: eso cubre lo que el inquilino
  deja de pagar. Nosotros guardamos el depósito.
- No decidimos disputas: lo hacen las partes, el mediador o el árbitro.
- No guardamos datos personales ni documentos en la cadena: solo huellas.
