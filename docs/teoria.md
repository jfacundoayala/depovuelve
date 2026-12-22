# La teoría detrás del vault

Volver al [README](../README.md). Cada idea va con su cuenta y con el lugar del código donde está.

## 1. Shares: una parte, no un monto

El vault no anota «Ana tiene 100 USDC». Anota «Ana tiene 100 shares», y una share es una parte de todo lo que hay adentro:

```
precio por share = activos / shares en circulación
tu posición      = tus shares × precio por share
```

Cuando el vault rinde, suben los activos y las shares quedan igual. Sube el precio, y con él la posición de todos a la vez, sin recorrer la lista de cuentas. Por eso `accrue` cuesta lo mismo con diez personas que con diez mil.

| Paso | Activos | Shares | Precio | Posición de Ana |
| :-- | --: | --: | --: | --: |
| Ana deposita 100 | 100 | 100 | 1,00 | 100 |
| `accrue(5)` | 105 | 100 | 1,05 | 105 |
| Beto deposita 105 | 210 | 200 | 1,05 | 105 |
| `accrue(10)` | 231 | 200 | 1,155 | 115,50 |

Beto recibe 100 shares por 105 USDC porque ya valen 1,05. No se lleva nada de lo que rindió antes de que llegara, y a Ana no le cambia el precio.

En el código: [`depositar`, `retirar` y `accrue`](../contracts/vault/src/lib.rs).

## 2. Para qué lado se redondea

Los contratos trabajan con enteros: 1 USDC son 10.000.000 de unidades. Al dividir siempre sobra algo, y alguien se lo queda. La regla es que **redondea a favor del vault**.

Con la share a 1,05, 100 USDC dan 95,2380952 shares, que al sacarlas valen 99,9999999 USDC. Quien deposita pierde como mucho lo que vale una unidad mínima de share, redondeado para arriba: con la share a 1,05, una o dos diezmillonésimas de USDC. Y el vault siempre puede pagarles a todos. Si redondeara al revés, repetir depósitos y retiros le sacaría plata al resto.

## 3. El ataque de inflación

Es la falla típica de los vaults. Quien ataca deposita una cantidad mínima y logra que cada share valga muchísimo. La persona siguiente deposita, la división redondea para abajo y recibe menos shares de las que pagó. La diferencia queda para quien atacó.

Hay dos maneras de inflar el precio, y las dos están cortadas:

| Cómo se infla | Qué lo corta |
| :-- | :-- |
| Mandarle tokens al vault por fuera | Los activos se llevan en una cuenta interna. Lo que llega por fuera no cuenta |
| Dejar un resto de shares casi nulo y repetir depósitos y retiros, para que el redondeo suba el precio | Cada cuenta tiene 0 shares o al menos 1 |

La segunda la encontramos en nuestra propia revisión, antes de desplegar. Con 58 vueltas, quien depositaba después 3.000 USDC perdía 174,48. Con una vuelta más, según una simulación aparte, recibía 0 shares y perdía todo. Es el hallazgo V-01 de la [auditoría](auditoria.md#7-revisión-del-vault-y-el-inversor-semana-5-16122026), y el test `nadie_infla_el_precio_con_restos_de_shares` cuida que no vuelva.

## 4. APY: de dónde sale el número

El APY cuenta el interés sobre el interés. Contamos cada `accrue` como un año y sacamos el ritmo promedio:

```
APY = precio ^ (1 / cantidad de accrues) - 1
```

| Accrues | Precio | Cuenta | APY |
| :-- | --: | :-- | --: |
| `accrue(5)` | 1,05 | 1,05 - 1 | 5,00 % |
| `accrue(5)` y `accrue(1)` | 1,0605 | 1,0605^(1/2) - 1 | 2,98 % |

Hasta el 22/12/2026 contábamos cada `accrue` como un mes. Un 5 % por mes, con interés compuesto, es `1,05^12 - 1 = 79,59 %` por año: la cuenta estaba bien, pero nadie paga eso de forma segura. El contrato no sabe de meses ni de años, solo aplica el porcentaje, así que el cambio es de la web y no del vault. El 5 % sigue siendo un ejemplo, no un rendimiento observado.

De dónde sale la plata importa más que el número. En el vault de la tarea **el interés lo pone el admin de su bolsillo**: no lo generan los depósitos. Y `accrue` paga un porcentaje sobre todo lo que hay en ese momento, así que quien deposita justo antes y retira después se lleva ese período entero sin haber esperado. En una simulación no molesta. Con plata real, el interés tiene que correr con el tiempo, como en Blend.

El 10,62 % que medimos en Blend es otra cuenta: interés **simple**, extrapolado de dos lecturas separadas por 45 segundos en la red de prueba. No se puede comparar con el 5 % del ejemplo ni dice cuánto rendiría en la red principal.

## 5. Composabilidad: contratos que usan contratos

El vault no conoce alquileres ni personas. Solo conoce cuentas con shares, y una cuenta puede ser otro contrato. Por eso dos productos distintos lo usan sin cambiarle una línea:

```mermaid
flowchart LR
    P([Personas]) --> N[Inversor] --> V[(Vault)]
    A([Alquileres]) --> G[Garantía] --> B[Puente] --> V
```

Tres detalles que hacen falta para que sea seguro:

- **Llamar con `try_`.** Si el vault rechaza la operación, el inversor recibe un error que puede explicar, en vez de cortarse sin motivo. Como devuelve error, la red deshace también la transferencia de la persona.
- **Autorizar lo justo.** El inversor le permite al vault una sola transferencia, por ese monto exacto (`authorize_as_current_contract`).
- **No creerle al otro contrato.** Al retirar, el inversor paga la diferencia de saldo que recibió de verdad, no lo que el vault dice que pagó.

En el código: [`invertir` y `retirar`](../contracts/inversor/src/lib.rs).

## 6. Qué riesgos hay, y cuáles se sumarían

En el vault de la tarea el rendimiento es simulado. Con un protocolo real detrás aparecen riesgos que ahí no existen:

| Riesgo | Hoy, en Testnet | Con un protocolo real |
| :-- | :-- | :-- |
| **Falla del contrato** | Pruebas al azar, tests de ataque y revisión propia. Sin auditoría externa | Se suma el riesgo del código del otro protocolo |
| **Liquidez** | No hay: el vault tiene siempre toda la plata | Si está prestada, puede no alcanzar para que todos salgan juntos |
| **Pérdidas** | El precio solo sube | Un préstamo impago lo puede bajar. El vault necesitaría una función para reconocer pérdidas, que hoy no tiene |
| **Oráculo** | No se usa | Un precio externo manipulado puede vaciar un mercado de préstamos |
| **Administración** | El admin solo puede sumar interés | Habría que limitar quién elige la estrategia, y con qué demora |
| **Token** | Circle puede congelar el USDC | Igual, y el USDC puede perder su paridad con el dólar |

No es solo teoría: [`vault-blend`](../contracts/vault-blend/src/lib.rs) presta en Blend, en Testnet, y tiene esos riesgos. Ahí el precio es la tasa del pool, así que una pérdida se refleja sola, y si no hay plata libre el retiro se rechaza sin tocar las shares.

Para el depósito de un alquiler esto importa más que el rendimiento: es plata que tiene que volver. Por eso cada garantía elige, en los términos que firman las dos partes, si el depósito rinde o queda quieto.
