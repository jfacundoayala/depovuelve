# Arquitectura

Volver al [README](../README.md). El detalle de la garantía está en [diseno.md](diseno.md) y los riesgos, en el [modelo de amenazas](amenazas.md).

## El sistema

```mermaid
flowchart TB
    subgraph nav["Navegador"]
        W["Web (React)"]
        B["Billetera o clave de prueba"]
    end
    subgraph red["Stellar Testnet"]
        N["Inversor"]
        V["Vault"]
        VB["Vault con Blend"]
        NB["Inversor de Blend"]
        BL["Pool de Blend"]
        G["Garantía"]
        P["Puente"]
        R["Recibo rDEPO"]
        U["USDC (Stellar Asset Contract)"]
    end
    E["Stellar Expert: historia de eventos"]

    W -- "arma y simula" --> red
    W -- "pide la firma" --> B
    B -- "transacción firmada" --> red
    W -- "lee movimientos" --> E
    N -- "try_depositar / try_retirar" --> V
    NB -- "try_depositar / try_retirar" --> VB -- "submit" --> BL
    G -- "depositar / retirar" --> P --> V
    G -- "acuña y quema" --> R
    N & V & G & P -- "transfer" --> U
```

No hay servidor propio ni base de datos. La web es estática y todo lo que muestra sale de la red.

## Los contratos

| Contrato | Responsabilidad | De quién depende | Quién lo puede cambiar |
| :-- | :-- | :-- | :-- |
| [`vault`](../contracts/vault/src/lib.rs) | Lleva activos y shares, y fija el precio | USDC | Nadie. El admin solo puede sumar interés |
| [`vault-blend`](../contracts/vault-blend/src/lib.rs) | Las mismas funciones, pero presta en Blend. Sin admin. También sigue [SEP-56](../contracts/vault-blend/src/estandar.rs) | Un pool de Blend y su USDC | Nadie |
| [`inversor`](../contracts/inversor/src/lib.rs) | Invierte por cada persona y muestra su posición | `vault` | Nadie |
| [`garantia`](../contracts/garantia/src/lib.rs) | Las reglas del depósito de un alquiler | USDC, `recibo` y una bóveda opcional | Nadie |
| [`puente`](../contracts/puente/src/lib.rs) | Adapta el vault a la interfaz de bóveda que usa la garantía | `vault` | Nadie |
| [`recibo`](../contracts/recibo/src/lib.rs) | Comprobante no transferible | `garantia`, que lo despliega | Nadie |

La garantía conoce una interfaz (`Boveda`), no un vault. El `puente` es el adaptador: para usar otra fuente de rendimiento se escribe otro adaptador, sin tocar la garantía.

### Una inversión, paso a paso

```mermaid
sequenceDiagram
    actor Ana
    participant N as Inversor
    participant V as Vault
    participant U as USDC
    Ana->>N: invertir(100)
    N->>U: transfer(Ana → Inversor, 100)
    N->>V: try_depositar(100)
    V->>U: transfer(Inversor → Vault, 100)
    alt el vault acepta
        V-->>N: 100 shares
        N-->>Ana: posición actualizada
    else el vault rechaza o no responde
        V-->>N: error
        N-->>Ana: VaultRechazo o VaultNoResponde
        Note over Ana,U: Soroban deshace todo, también la primera transferencia
    end
```

## Lo que tiene que valer siempre

Son las reglas que sostienen el sistema. La mayoría se prueba con secuencias al azar (`proptest`), y varias se controlan además en los contratos publicados con `npm run salud`. La tabla dice cuáles.

| Regla | Prueba al azar | En Testnet |
| :-- | :-- | :-- |
| El vault tiene al menos la plata que dicen sus cuentas | [`vault/invariantes.rs`](../contracts/vault/src/invariantes.rs) | `npm run salud` |
| Las shares de cada uno suman las que circulan | ídem | `npm run salud` |
| El precio por share no baja mientras haya shares | ídem | |
| Todos pueden retirar todo, en cualquier momento | ídem | |
| Sin rendimiento, nadie gana a costa de otro | ídem | |
| Toda garantía cierra, y el propietario no cobra más que lo reconocido | [`puente/invariantes.rs`](../contracts/puente/src/invariantes.rs) | |
| El puente respalda todas las cuotas de la garantía | ídem | `npm run salud` |
| Los bTokens que tiene el vault de Blend alcanzan para todas sus shares | [`vault-blend/test.rs`](../contracts/vault-blend/src/test.rs) | `npm run salud` |
| Lo que no se invirtió está entero en el contrato de la garantía | [`puente/invariantes.rs`](../contracts/puente/src/invariantes.rs) | `npm run salud` |
| Hay un recibo por cada USDC guardado | Tests de `garantia` | `npm run salud` |

## La web

```
frontend/src/
  stellar/     la única puerta al SDK: configuración, lecturas, firma, envío, eventos y errores
  dominio/     cuentas sin pantalla ni red: vault, tipo de cambio, cuentas de prueba
  pantallas/   una por sección
  ui/          piezas que se reusan
```

- Las pantallas importan de `stellar/` y de `dominio/`. Ninguna arma una transacción por su cuenta.
- Cada sección se baja cuando se abre, y el kit de billeteras, recién al tocar «Conectar».
- Los movimientos salen de dos fuentes. El RPC guarda unos 7 días; Stellar Expert, toda la historia. Si una falla, alcanza con la otra.

## Decisiones

| Decisión | Por qué | Lo que cuesta |
| :-- | :-- | :-- |
| Contratos sin `upgrade` ni pausa | Quien deposita sabe que las reglas no cambian | Un arreglo obliga a desplegar otro contrato y migrar |
| Los activos se llevan en una cuenta interna, no con el saldo | Mandarle tokens al vault por fuera no mueve el precio | Lo que se manda por error no se recupera |
| Cada cuenta tiene 0 shares o al menos 1 | Con muy pocas shares, el redondeo permite inflar el precio y sacarle plata al que sigue | No se puede dejar un resto menor que 1 share |
| El admin paga el interés en USDC en cada `accrue` | La ganancia que se ve se puede cobrar | El rendimiento es simulado y depende del admin |
| Un puente separado, con una semilla fija | La garantía no depende de este vault, y el resto de una garantía no traba a otra | Un contrato más y 2 USDC de prueba inmovilizados |
| Un vault aparte para Blend, con las mismas funciones | El inversor y el puente sirven para los dos sin cambios, y el de la tarea queda como lo pide la consigna | Dos vaults que mantener |
| Una share del vault de Blend es un bToken | El precio sale de la tasa del pool: no hay cuenta propia que inflar | No se cobran los BLND que el pool pudiera repartir |
| Los alquileres no van a Blend | Es plata que tiene que volver en una fecha, y un pool puede no tener liquidez ese día | El rendimiento de los alquileres sigue siendo simulado |
| Cada garantía elige si se invierte | El riesgo del vault es del inquilino: tiene que poder decir que no | Dos caminos para la plata, y las cuentas tienen que cerrar en los dos |
| El vault de la tarea no sigue SEP-56, y el de Blend sí | La consigna pide shares, precio y `accrue`. El de Blend es el que tendría sentido usar desde otra app | El de la tarea necesita un adaptador |

### El estándar de vaults, SEP-56

[SEP-56](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0056.md) es la interfaz estándar de vaults en Soroban, parecida a ERC-4626. El vault de Blend tiene las dos caras, sobre las mismas shares:

| SEP-56 | Nombre propio, el que usan el inversor y el puente |
| :-- | :-- |
| `query_asset` | `token` |
| `total_assets`, `total_supply` | `estado` |
| `convert_to_assets`, `preview_redeem` | `valor` |
| `deposit`, `redeem` | `depositar`, `retirar` |
| `balance`, y las shares como token SEP-41 | `shares_de` |
| `convert_to_shares`, `mint`, `withdraw`, los `preview_` y los `max_` | Solo en SEP-56 |

- Firma `operator`. Para mover plata de otra cuenta necesita su `approve`: el del token al depositar, el de las shares al retirar.
- `mint` y `withdraw` redondean para arriba, el resto para abajo: siempre a favor del vault. Cada `preview_` da lo mismo que la operación.
- `max_deposit` mira si el pool está abierto y su tope. `max_withdraw` y `max_redeem`, cuánta plata tiene libre.
- Quemar shares con `burn` no paga nada. Para cobrar está `redeem`.

## Camino a mainnet

1. Elegir un pool de Blend de la red pública, con un tope por persona y un aviso si queda poca plata libre. En Testnet ya funciona.
2. Código verificado (SEP-55) también en el vault de la tarea y su inversor, que se desplegaron antes del release v2.0.0. Los demás ya lo tienen.
3. Auditoría externa y dictamen legal en Costa Rica.
