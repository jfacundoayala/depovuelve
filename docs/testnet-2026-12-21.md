# Casos en Testnet

Contrato: [`CC4KEOMDURI4PPZIQ7TZGL64KJM5H2L54QBQDNX2VRJ6GMM43DX3EX7G`](https://stellar.expert/explorer/testnet/contract/CC4KEOMDURI4PPZIQ7TZGL64KJM5H2L54QBQDNX2VRJ6GMM43DX3EX7G)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [c279c899ab…](https://stellar.expert/explorer/testnet/tx/c279c899ab69a405659c8da508717eac2261b4a0f3cd3af6b07b20c136d87833) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [c1a7b993e0…](https://stellar.expert/explorer/testnet/tx/c1a7b993e07973d69e608d850ba5ac150bee5b784a7b1c9ee669dee7d0b1a4fa) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [d935f6f8a0…](https://stellar.expert/explorer/testnet/tx/d935f6f8a055eabbcdf0520b9512b11edf7dd6fc11a8e43ff6edc2d19739fe2b) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [90beb644cf…](https://stellar.expert/explorer/testnet/tx/90beb644cffdab3fb427caf2b4f218cb6fa0d36efda47bbf2d540da350577469) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [2f5b4661e6…](https://stellar.expert/explorer/testnet/tx/2f5b4661e611002648a2b2fec569738dbd768be1bea685f22ffa4f72209f350c) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [94022d8d53…](https://stellar.expert/explorer/testnet/tx/94022d8d53e2768d8762ad48f82ff182174dd0aca70f625311c38eb242a87dc1) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [1e0b8da20e…](https://stellar.expert/explorer/testnet/tx/1e0b8da20e1c46f3eb4cffa0fadbd9d0186d9dfa1a8847d334ae46b23967d10d) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [59b827326b…](https://stellar.expert/explorer/testnet/tx/59b827326ba7c7107de0e96f6c403716dbb2090cdf73ac2d31886b9b9f23d426) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [f9591fced8…](https://stellar.expert/explorer/testnet/tx/f9591fced8d0bad20cdf0837e6dd26a18a1d5cc172fbf86615db35c72366b846) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [fe4093395b…](https://stellar.expert/explorer/testnet/tx/fe4093395b53206d38bddad57592273d86b3291ad65d6a8cb91fe0dddc6454d1) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [9d59bd93e6…](https://stellar.expert/explorer/testnet/tx/9d59bd93e611e1501efac5ce26f772b482bdc794ed0f9c35e7d460d518d3b28d) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [9b9f4ddacb…](https://stellar.expert/explorer/testnet/tx/9b9f4ddacb7e679b4818ee1a7cfcf92d531305a747c691ebaef6a7835557c139) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [a93ee17e98…](https://stellar.expert/explorer/testnet/tx/a93ee17e98b1422817ef08f141a056cb63d4981a8531e4a2ff0f88d8f9106141) |
| Caso 4: el inquilino propone la salida anticipada | `proponer_fin` | [a82700be1b…](https://stellar.expert/explorer/testnet/tx/a82700be1b132824dbebcb16ed37eb2c82499414614e855c6891fa03f320c024) |
| Caso 4: la inmobiliaria firma la misma fecha | `aceptar_fin` | [eddf41e281…](https://stellar.expert/explorer/testnet/tx/eddf41e281b957a4fb879a36a70418eaa77b128673547373dea2bb2fd934f4fb) |
| El vault rinde 1 %: los depósitos guardados valen más | `accrue` | [3a599a5e64…](https://stellar.expert/explorer/testnet/tx/3a599a5e6433de96567f4e7e4b876eb41847e4564e30d5e8c5c3dda01a8c9f94) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [2ceb4a40df…](https://stellar.expert/explorer/testnet/tx/2ceb4a40df4f47879a91511aafef2e75cad102a15211915873c9e27a6dca5d91) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [7c79f469de…](https://stellar.expert/explorer/testnet/tx/7c79f469def956c15950e7a5a7a6a0768e6c55fcef91d48fa50a85e813965901) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [02ebe8fae7…](https://stellar.expert/explorer/testnet/tx/02ebe8fae7ce234d75d19e3665bf265764c9a14c5b3b26e1109d15d9fcc5b073) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [26a59c52ca…](https://stellar.expert/explorer/testnet/tx/26a59c52ca0c583136383f42afecb9fe7513342bf6f130965fefab3548d21e11) |
| Caso 2: el inquilino disputa | `disputar` | [e3eaed2689…](https://stellar.expert/explorer/testnet/tx/e3eaed26890f50179f41651ecd391683b1e957bd5cc5867fe4331b2138594047) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [d62d2177d1…](https://stellar.expert/explorer/testnet/tx/d62d2177d1daad32b73a685a094399f21a8cf040309190af7f02054eb593c4e9) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [55d0bf5550…](https://stellar.expert/explorer/testnet/tx/55d0bf55500a36a2595c04e1ba3f691f57ca6e98916cd7deba422f44372a1d19) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [8c8ca03915…](https://stellar.expert/explorer/testnet/tx/8c8ca0391589651db1451d431ff9ea5d5dd5cea77ea02c64ec06dcf3956b65f2) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [ce8f3396bf…](https://stellar.expert/explorer/testnet/tx/ce8f3396bffcb08593b22191faee426803d74d16972fb3f357cb66a58137c4b1) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [79f20ca888…](https://stellar.expert/explorer/testnet/tx/79f20ca88849f11ef6526d5e7500ed7719c4c69523b9f6e6a5e38b59c6f68daf) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [13f8d733b1…](https://stellar.expert/explorer/testnet/tx/13f8d733b1e27d03599cabfbafc859705a6b987e9e6183555706c0aa0aa6bacc) |
| La inmobiliaria aprueba al contrato por una tarifa más | `approve` | [2ad2f9a3f9…](https://stellar.expert/explorer/testnet/tx/2ad2f9a3f91022cc8628aa02c7821b79cadab5dc637dad8893743daa6c68defe) |
| Garantía abierta (500 USDC, un año): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [a8b44ae7b2…](https://stellar.expert/explorer/testnet/tx/a8b44ae7b2bfc96d3e147299a9b64db08d1670b63031314c23902d52291438da) |
| Garantía abierta (500 USDC, un año): el inquilino aprueba al contrato por el monto | `approve` | [e972c37f21…](https://stellar.expert/explorer/testnet/tx/e972c37f21eb1bac544a23e2fdfed7855e74276d026018101a2b24e191c2b19e) |
| Garantía abierta (500 USDC, un año): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [f3bab5ba84…](https://stellar.expert/explorer/testnet/tx/f3bab5ba844645a8a282b3af87b5cf6cd54b788813a7009e38536f1718bf5f13) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

Los casos de los contratos anteriores: [20/12/2026](testnet-2026-12-20.md) y [9/12/2026](testnet-2026-12-09.md).
