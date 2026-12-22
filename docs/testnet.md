# Casos en Testnet

Contrato: [`CAQCRSO3ZLLW5V6VQ3LSAJ2ZFBC5ORFLE6KN6KZZPC7OTVUIYVTRDFUJ`](https://stellar.expert/explorer/testnet/contract/CAQCRSO3ZLLW5V6VQ3LSAJ2ZFBC5ORFLE6KN6KZZPC7OTVUIYVTRDFUJ)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [6583da9bea…](https://stellar.expert/explorer/testnet/tx/6583da9beaa4aa864a2cb76d18f90f184f1ce5e6b375f14346c4fb1c24750e81) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [bdcf286f20…](https://stellar.expert/explorer/testnet/tx/bdcf286f204fe87c1b4274008cbb00c19500721a7b41abe6ce5d89d6cc6647de) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [1ec6b4f495…](https://stellar.expert/explorer/testnet/tx/1ec6b4f495986f628b2cb1c965e22a3afea96f18d3edac14050773e85286a410) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [04b30ba703…](https://stellar.expert/explorer/testnet/tx/04b30ba7035e60700a2cbc71526385f9a6ef4ee5da8fdf157a6762e60a4d239d) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [784720381c…](https://stellar.expert/explorer/testnet/tx/784720381c4232703c0863a20c49c65476049d322e2320c93e0d8caf5fcad55c) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [a76d358588…](https://stellar.expert/explorer/testnet/tx/a76d358588a1a2eff1ac8601d32b1eb2cf159f4966135af3fed1849ec614327c) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [682614bcd2…](https://stellar.expert/explorer/testnet/tx/682614bcd2850db394f216f709ba978f42205fb04edc3f6c478ced5747e84181) |
| Caso 3 (400 USDC, sin invertir): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [86f1af9cc0…](https://stellar.expert/explorer/testnet/tx/86f1af9cc042bf46a29cf2d7fb7de120f7d3682aec61f0d16ec5d6869f84aa66) |
| Caso 3 (400 USDC, sin invertir): el inquilino aprueba al contrato por el monto | `approve` | [ccce928f8b…](https://stellar.expert/explorer/testnet/tx/ccce928f8b6dca32e25094914c9afa1e8791ea5fd7e007a53525816be4e0ba78) |
| Caso 3 (400 USDC, sin invertir): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [4d4715c094…](https://stellar.expert/explorer/testnet/tx/4d4715c094cb8640814bf4518bd91c60132aad482ca703ee6efb6100f27717b4) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [f3ef5a3fdb…](https://stellar.expert/explorer/testnet/tx/f3ef5a3fdb18db25c4acc4eeda77c557a52836955611bcef1019a54cfe05cf5c) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [08dc2a1650…](https://stellar.expert/explorer/testnet/tx/08dc2a1650a0d667517c011830f6511a63397773671ca4c9a61c6168a55424dd) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [ceeb5c4b9b…](https://stellar.expert/explorer/testnet/tx/ceeb5c4b9b4ab288708fdb9221b3d83a4be4f41ac0114c4216a0f01789a7e579) |
| Caso 4: el inquilino propone una fecha | `proponer_fin` | [4ecc0bbbe5…](https://stellar.expert/explorer/testnet/tx/4ecc0bbbe50535c1b75517510118682fdeb02d8f364290b02e671c0344df7e65) |
| Caso 4: la inmobiliaria la rechaza | `cancelar_fin` | [dc634f7707…](https://stellar.expert/explorer/testnet/tx/dc634f77073767257291dd0e8a6276bd078f5e56a524c84947a19b57bfae9106) |
| Caso 4: el inquilino propone salir antes | `proponer_fin` | [76c1d944e0…](https://stellar.expert/explorer/testnet/tx/76c1d944e07e6ebf39cc7803caa608ccb0845b2f501d0a7112cdebd06d682c5a) |
| Caso 4: la inmobiliaria firma la misma fecha | `aceptar_fin` | [2c2a06d58b…](https://stellar.expert/explorer/testnet/tx/2c2a06d58b52a92edaf8a8499798f6d2bc2b55d9d2053b5ea8a491d13d1054f0) |
| El vault rinde 1 %: los depósitos guardados valen más | `accrue` | [a81cc9a293…](https://stellar.expert/explorer/testnet/tx/a81cc9a293e03643e384ea177535cebadf73a1ddf72a25251567036e92e44a50) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [ced0237a4d…](https://stellar.expert/explorer/testnet/tx/ced0237a4d0d04628025b674ebe66fedfd1a6ce0ae32d1c98c205d92ca47b674) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [7bfba8e978…](https://stellar.expert/explorer/testnet/tx/7bfba8e978a3200a0d65a58b9809d328b23ab1d67f10d82a5ae14b5e0058c55c) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [520eb7acac…](https://stellar.expert/explorer/testnet/tx/520eb7acacec7a9db991ba8083c20360eff347288449dbae2bc2608bee8eb445) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [eca3bfde48…](https://stellar.expert/explorer/testnet/tx/eca3bfde4847afa3444c014e0a2a119c105a9ede272a07a74bc0f0e8937e8076) |
| Caso 2: el inquilino disputa | `disputar` | [27f2f375b3…](https://stellar.expert/explorer/testnet/tx/27f2f375b39a2a14e4566da35e946d682340bf448f294db2eb0105bdabaa8b04) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [86e8e33454…](https://stellar.expert/explorer/testnet/tx/86e8e3345482b61efcb7422bdd92a7b2f8a88245c9fbef00b79767f6de6f63b6) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [d2410ce7d8…](https://stellar.expert/explorer/testnet/tx/d2410ce7d891806e3a17d496ee690e5365031c34ba23c3ab939e5dff8f1f792d) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [81e8abeec0…](https://stellar.expert/explorer/testnet/tx/81e8abeec0da8b35b192c8bd67a4c7d147ad20a8aa8fee28c62aba243c2138b3) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [7fc8d2ea2e…](https://stellar.expert/explorer/testnet/tx/7fc8d2ea2e02b4c50bd9edbace766c48f29ba7ca87ce1472a8425a8f5aa8ade1) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [30d2fa8cca…](https://stellar.expert/explorer/testnet/tx/30d2fa8ccae8c103d0aa5ab0792e1c307394855db024a18954830004b4768cc6) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [2332040e7b…](https://stellar.expert/explorer/testnet/tx/2332040e7bdaec15270556b5a9cdb9bc0c4685232dab6d83f9d87925a7fd4a36) |
| La inmobiliaria aprueba al contrato por una tarifa más | `approve` | [1e81da4d4f…](https://stellar.expert/explorer/testnet/tx/1e81da4d4fe19838bcb0dd4b145d1291fa8f6c21b95430ce181a0ebb1b3f0d0a) |
| Garantía abierta (500 USDC, un año): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [170f5a676a…](https://stellar.expert/explorer/testnet/tx/170f5a676a0b724d91ddd46d8356d79999cab103adeb88eddd560c2aaad29cde) |
| Garantía abierta (500 USDC, un año): el inquilino aprueba al contrato por el monto | `approve` | [118366c415…](https://stellar.expert/explorer/testnet/tx/118366c4155a9b41e9ecb8d7a9b6ea37287f93727290499886fa499fb62d3c52) |
| Garantía abierta (500 USDC, un año): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [a19c195ee1…](https://stellar.expert/explorer/testnet/tx/a19c195ee1bd8f48fc47f8ae2c21fbdd0a9efa544afcf588d9414eca55acc1e1) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

Los casos de los contratos anteriores: [21/12/2026, v3.0.0](testnet-2026-12-21-v3.0.0.md), [21/12/2026, v2.0.0](testnet-2026-12-21.md), [20/12/2026](testnet-2026-12-20.md) y [9/12/2026](testnet-2026-12-09.md).
