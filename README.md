<p align="center"><img src="frontend/public/logo.svg" alt="" width="72" /></p>

# Garantía USDC

**La garantía del alquiler, en dólares y con reglas de devolución que se cumplen solas.**

Un contrato de Stellar guarda el depósito en garantía de un alquiler en USDC. La plata no
queda en manos del propietario ni de una inmobiliaria: queda en el contrato, y solo sale por
las reglas que firmaron las dos partes. Si nadie hace nada, vuelve al inquilino.

Tarea "Tu idea, con dinero adentro" del Pura Vida Bootcamp · Stellar Testnet · USDC de prueba.

| | |
| :-- | :-- |
| Web | _se completa al publicar_ |
| Contrato en Testnet | _se completa al desplegar_ |
| Casos reales en la red | [`docs/testnet.md`](docs/testnet.md) |

## El problema

En Argentina, el DNU 70/2023 reemplazó el artículo 1196 del Código Civil y Comercial. Hoy dice
que las partes "pueden determinar libremente las cantidades y moneda" del depósito en garantía
"y la forma en que serán devueltas al finalizar la locación"
([DNU 70/2023, art. 255](https://www.argentina.gob.ar/normativa/nacional/decreto-70-2023-395521/texto)).

Antes, la ley fijaba un tope y cómo se devolvía. Ahora el depósito se puede pactar en dólares y
la ley ya no trae una regla de devolución por defecto. Lo que pase al final depende de lo que
diga el contrato y de la buena voluntad de quien tiene la plata. Si el propietario no devuelve,
al inquilino le queda reclamar, con una carta documento o un juicio que puede costar más que el
depósito.

Del otro lado, el propietario también quiere algo: poder cobrar un daño real sin pelear meses.

### Cómo se resuelve hoy

| Hoy | Qué falta |
| :-- | :-- |
| Efectivo o dólares en mano al propietario | Nadie ve dónde está la plata ni si se gastó |
| Depósito en la inmobiliaria | Depende de la inmobiliaria, y sus reglas no son públicas |
| Cláusula de devolución en el contrato de papel | Si no se cumple, hay que ir a juicio |

## Para quién es

Para un inquilino y un propietario que pactan el depósito en dólares y quieren que la regla de
devolución esté escrita y se cumpla sola. También para una inmobiliaria que quiera mostrar que
no toca la plata de los depósitos.

No es para alquileres en pesos con ajustes por inflación, ni para cobrar el alquiler mes a mes.

## Cómo funciona

```mermaid
flowchart LR
    P([Propietario]) -- "1 crear" --> C[Contrato]
    I([Inquilino]) -- "2 approve + depositar" --> C
    C -- "sin reclamo: 100 %" --> I
    P -- "3 reclamar con prueba" --> C
    C -- "lo no reclamado, en el acto" --> I
    I -- "4 aceptar o disputar" --> C
    M([Mediador]) -- "5 decidir entre 0 y lo reclamado" --> C
    C -- "lo reclamado o decidido" --> P
```

| Acción | Quién firma | Qué hace |
| :-- | :-- | :-- |
| `crear(propietario, términos)` | Propietario | Fija inquilino, mediador, monto, fin, plazos y la huella del contrato firmado |
| `cancelar(id)` | Propietario | Anula la garantía si todavía no se depositó |
| `approve(...)` en el token USDC | Inquilino | Permite al contrato cobrar el monto exacto, con vencimiento de un día |
| `depositar(id, términos)` | Inquilino | El contrato cobra con `transfer_from`. Si los términos no son los que leyó, falla |
| `liberar(id)` | Propietario | Devuelve todo al inquilino, cuando quiera |
| `reclamar(id, monto, huella)` | Propietario | Después del fin y dentro del plazo. Lo no reclamado vuelve en el acto |
| `devolver_sin_reclamo(id)` | Cualquiera | Si nadie reclamó a tiempo, devuelve el 100 % al inquilino |
| `aceptar_reclamo(id)` / `disputar(id)` | Inquilino | Paga lo reclamado o abre la disputa |
| `ejecutar_reclamo_firme(id)` | Cualquiera | Si el inquilino no respondió a tiempo, paga el reclamo |
| `laudar(id, al_propietario)` | Mediador | Reparte lo reclamado: entre 0 y el total va al propietario, el resto al inquilino |
| `liquidar_sin_laudo(id)` | Cualquiera | Si el mediador no decidió a tiempo, todo vuelve al inquilino |
| `retirar(cuenta, destino)` | Dueño del pago | Cobra un pago que no pudo entrar (por ejemplo, sin línea de confianza de USDC) |

Lecturas sin firmar: `obtener`, `cantidad`, `totales`, `retirable`, `token`, `min_plazo`.

## Por qué el dinero se mueve así

| Regla | Por qué |
| :-- | :-- |
| **El depósito entra con `approve` + `transfer_from`** | El inquilino autoriza un monto exacto y el contrato lo cobra en el mismo paso en que registra la garantía. Así nunca hay plata "mandada" sin una garantía detrás, y el contrato no puede cobrar más de lo aprobado ni dos veces |
| **La plata queda en el contrato, sin administrador** | Ni el propietario, ni la inmobiliaria, ni quien escribió el código la pueden sacar por fuera de las reglas. El contrato no tiene `admin` ni `upgrade` |
| **Sin reclamo a tiempo, vuelve el 100 %** | El caso normal (no hay daños) no tiene que depender de que el propietario se acuerde o quiera devolver. Cualquiera puede ejecutar la devolución, incluso el inquilino |
| **El reclamo necesita una prueba y lo no reclamado vuelve en el acto** | El propietario no puede retener todo para negociar. Solo queda trabado lo que reclama, y queda la huella SHA-256 de su prueba (fotos, facturas, acta) |
| **Si el inquilino calla, el reclamo queda firme** | Protege al propietario: el inquilino no puede trabar el pago con solo no responder |
| **El mediador decide entre 0 y lo reclamado** | Ni puede dar más de lo reclamado ni tocar lo que ya volvió. Si no decide a tiempo, todo vuelve al inquilino, que es quien puso la plata |
| **Un pago que no entra queda para retirar** | Si una cuenta borra su línea de confianza de USDC, la transferencia fallaría y trabaría el cierre. En cambio, el monto queda a su nombre y lo cobra con `retirar` |

Cada estado tiene una salida por defecto: **nadie puede trabar la plata quedándose callado.**

### Mecánicas de la consigna

| Mecánica | Dónde |
| :-- | :-- |
| Cobrar con `approve` + `transfer_from` | `depositar` en [`contracts/garantia/src/lib.rs`](contracts/garantia/src/lib.rs) y "1. Aprobar / 2. Depositar" en la web |
| Guardar fondos y pagarlos según reglas | El saldo de cada garantía queda en el contrato hasta `liberar`, `reclamar`, `aceptar_reclamo` o `laudar` |
| Repartir o devolver según una condición | `devolver_sin_reclamo`, `ejecutar_reclamo_firme` y `liquidar_sin_laudo` dependen de que venza un plazo; `laudar` reparte |

## Seguridad: intentos sin permiso

Los tests firman cada llamada solo con la cuenta del intruso (`mock_auths`) y comprueban que
falla y que no se movió ni un centavo:

- [`un_intruso_no_puede_mover_la_garantia`](contracts/garantia/src/test.rs): un tercero intenta
  `liberar` y `reclamar` en nombre del propietario. Falla, y con la firma del propietario la
  misma llamada sí funciona.
- `un_intruso_no_puede_sacar_usdc_del_contrato_por_el_token`: pide al token USDC un `transfer`
  desde el contrato a su cuenta.
- `un_intruso_no_puede_usar_el_approve_del_inquilino`: intenta `transfer_from` con el permiso
  que el inquilino le dio al contrato, y `depositar` en nombre del inquilino.
- `el_propietario_no_puede_laudar_en_lugar_del_mediador` y `nadie_retira_lo_retenido_de_otro`.

En total el contrato tiene 23 tests: depósito sin `approve` o con `approve` menor, términos
cambiados, cada plazo antes y después de vencer, reparto exacto, pagos retenidos y eventos.

## Transparencia

La sección **Transparencia** de la web muestra, sin conectar ninguna wallet:

- el saldo de USDC del contrato, leído del token;
- los totales que lleva el contrato (depositado, devuelto a inquilinos, pagado a propietarios)
  y si las cuentas cierran con el saldo;
- cada movimiento (depósitos, pagos, retiros, reclamos y cierres) con su link a Stellar Expert.

Los movimientos salen de los eventos del contrato, por la API de Stellar Expert, que guarda la
historia completa. Si no responde, la web usa el RPC de Soroban, que guarda los últimos días.

En la cadena solo quedan montos, direcciones y huellas. Nunca nombres, DNI ni los archivos.

## Correr

Contrato, con Docker (en Windows, Control de aplicaciones puede bloquear `cargo test` nativo):

```bash
bash scripts/contratos.sh test     # 23 tests
bash scripts/contratos.sh build    # compila wasm/garantia_usdc.wasm
```

Despliegue y casos en Testnet, con el [CLI de Stellar](https://developers.stellar.org/docs/tools/cli):

```bash
bash scripts/testnet.sh cuentas      # cuentas de prueba, línea de confianza y USDC por el DEX
bash scripts/testnet.sh desplegar    # sube el contrato y escribe frontend/src/contrato.json
bash scripts/testnet.sh casos        # dos casos reales; anota cada transacción en docs/testnet.md
```

Web, con Node.js 22:

```bash
cd frontend
npm install
npm run dev
npm test
```

Para probar la web hacen falta tres cuentas de Testnet (propietario, inquilino y mediador). La
web activa la cuenta con Friendbot, agrega la línea de confianza de USDC y enlaza el
[faucet de Circle](https://faucet.circle.com/) para conseguir USDC de prueba. Con plazos en
minutos, un caso entero se recorre en un rato.

## Qué no hace

- No ajusta el depósito por inflación ni paga intereses.
- No cobra el alquiler.
- No guarda datos personales ni documentos: solo sus huellas.
- No elige al mediador: lo acuerdan las partes al crear la garantía.
- El USDC de Testnet no tiene valor. En mainnet se usaría el USDC de Circle.

## Stack

Soroban (`soroban-sdk` 28) · USDC de Circle vía su Stellar Asset Contract · React + Vite ·
Stellar Wallets Kit · API de Stellar Expert · Soroban RPC y Horizon.

Facundo Ayala · Pura Vida Bootcamp, diciembre de 2026.
