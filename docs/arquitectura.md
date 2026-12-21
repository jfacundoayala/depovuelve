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
    G -- "depositar / retirar" --> P --> V
    G -- "acuña y quema" --> R
    N & V & G & P -- "transfer" --> U
```

No hay servidor propio ni base de datos. La web es estática y todo lo que muestra sale de la red.

## Los contratos

| Contrato | Responsabilidad | De quién depende | Quién lo puede cambiar |
| :-- | :-- | :-- | :-- |
| [`vault`](../contracts/vault/src/lib.rs) | Lleva activos y shares, y fija el precio | USDC | Nadie. El admin solo puede sumar interés |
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

Son las reglas que sostienen el sistema. Cada una se prueba con secuencias al azar (`proptest`) y con los contratos publicados.

| Regla | Prueba al azar | En Testnet |
| :-- | :-- | :-- |
| El vault tiene al menos la plata que dicen sus cuentas | [`vault/invariantes.rs`](../contracts/vault/src/invariantes.rs) | `npm run salud` |
| Las shares de cada uno suman las que circulan | ídem | `npm run salud` |
| El precio por share no baja mientras haya shares | ídem | |
| Todos pueden retirar todo, en cualquier momento | ídem | |
| Sin rendimiento, nadie gana a costa de otro | ídem | |
| Toda garantía cierra, y el propietario no cobra más que lo reconocido | [`puente/invariantes.rs`](../contracts/puente/src/invariantes.rs) | |
| El puente respalda todas las cuotas de la garantía | ídem | `npm run salud` |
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
| Interfaz propia y no SEP-56 | La consigna pide shares, precio y `accrue`, y las shares no necesitan transferirse | Otros protocolos no lo pueden usar sin un adaptador |

### Qué faltaría para SEP-56

[SEP-56](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0056.md) es la interfaz estándar de vaults en Soroban, parecida a ERC-4626. Este vault ya tiene la misma lógica con otros nombres:

| SEP-56 | Acá |
| :-- | :-- |
| `query_asset` | `token` |
| `total_assets`, `total_supply` | `estado` |
| `convert_to_assets` | `valor` |
| `deposit`, `redeem` | `depositar`, `retirar` |
| `convert_to_shares`, `mint`, `withdraw` y las funciones `max_` y `preview_` | No están |
| Las shares como token SEP-41 | No: son un saldo interno que no se transfiere |

## Camino a mainnet

1. Una estrategia de rendimiento real detrás del vault, por ejemplo un pool de préstamo, con su propio adaptador.
2. Interfaz SEP-56 y shares SEP-41.
3. Corregir los límites P-01 a P-04 de la [auditoría](auditoria.md#9-el-puente-y-el-cambio-de-fecha-20122026) en un despliegue nuevo.
4. Código verificado (SEP-55) en los cinco contratos.
5. Auditoría externa y dictamen legal en Costa Rica.
