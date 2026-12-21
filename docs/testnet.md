# Casos en Testnet

Contrato: [`CABJM6IQVYFISBLXLNZKPFQOOOS2JZJ5ZSLQPAPGG7WUK7BB55UYMPZK`](https://stellar.expert/explorer/testnet/contract/CABJM6IQVYFISBLXLNZKPFQOOOS2JZJ5ZSLQPAPGG7WUK7BB55UYMPZK)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [6ab43756ee…](https://stellar.expert/explorer/testnet/tx/6ab43756eede2c743185f699a1e4b7a6fbacf15bc914f3f3e98eb67fc4a52178) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [47d2c611e4…](https://stellar.expert/explorer/testnet/tx/47d2c611e43c4efcedd959fd0b559559f21bc05381c401c1f1244173fa563a67) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [51cd19b390…](https://stellar.expert/explorer/testnet/tx/51cd19b390b0556eb0fa8fd4c1b91c686cfec091ecc6c58b18f11b5e41a9ef51) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [7584ac0167…](https://stellar.expert/explorer/testnet/tx/7584ac0167714ce13fd18571f7be60359b21de4be29414aae8deb7f1677e0474) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [28b0d867c8…](https://stellar.expert/explorer/testnet/tx/28b0d867c80a6aa9f9134cef81ddc0b3a8baac5c82f9bbc2d27d55f81e16f45c) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [90528ef9e9…](https://stellar.expert/explorer/testnet/tx/90528ef9e93f9096e853e274fa9347d293e7bf568db4abd4e1f887f08f7ca5dd) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [ef3d236966…](https://stellar.expert/explorer/testnet/tx/ef3d236966cb4f0120342c515762cae31bfcf963952f6bdb4eb1b583cdb192c8) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [ff33c5d270…](https://stellar.expert/explorer/testnet/tx/ff33c5d2708d01d484563e87af80dab638646034eb33bba00f9c42a41daaf692) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [641826bc9a…](https://stellar.expert/explorer/testnet/tx/641826bc9a094850be7bfd281a56164cc5027cfec74ab0696147a9536197a058) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [854fff716a…](https://stellar.expert/explorer/testnet/tx/854fff716af8695a62c9b833b598f3ba239b0847fe895a33198aabdb50c9ff18) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [e903ba9898…](https://stellar.expert/explorer/testnet/tx/e903ba9898d26eb0e93457087a52db6e312909753a8dbce1a9b66eee95cd3268) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [c25630dc3b…](https://stellar.expert/explorer/testnet/tx/c25630dc3b74efd258ee90d8500b8649f39643848619e0f0190c54daece0dd5d) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [5ec0836a15…](https://stellar.expert/explorer/testnet/tx/5ec0836a15e9510dcaf2cbf18c6e1e7d181e6b2677d4802784545394aef89334) |
| Caso 4: el inquilino propone la salida anticipada | `proponer_fin` | [9ea0bf941b…](https://stellar.expert/explorer/testnet/tx/9ea0bf941b7f192450542602c04addfbb7b2b1e03b88b7cc5f63d3190f292abf) |
| Caso 4: la inmobiliaria firma la misma fecha | `aceptar_fin` | [f3b94e2355…](https://stellar.expert/explorer/testnet/tx/f3b94e23552a0f33359e7f4f2d2632af88e2465358dd2dddf05b6f6d7fc05e8a) |
| El vault rinde 1 %: los depósitos guardados valen más | `accrue` | [baa38699e3…](https://stellar.expert/explorer/testnet/tx/baa38699e3e5ae5e1dc89e079f1c895f9818be8b4c24be1717ad945f39732888) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [20aaf22665…](https://stellar.expert/explorer/testnet/tx/20aaf226653e517c96102a4b886c8605598e995e406f6d0e956e03c3e54fe1a8) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [29f27b2609…](https://stellar.expert/explorer/testnet/tx/29f27b26096741980996c9ca41cc7e4c8ff7007653b18dd9e1e5d976ce9debb6) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [e58a8160e9…](https://stellar.expert/explorer/testnet/tx/e58a8160e98b10805485280c9027e7911acb7dfc290d53bf8198872f412bbca9) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [57e5c085bd…](https://stellar.expert/explorer/testnet/tx/57e5c085bd7e0c1250e98795608dc4f8050cadd03cc46c01767dad8800f3dcf7) |
| Caso 2: el inquilino disputa | `disputar` | [7612986b5a…](https://stellar.expert/explorer/testnet/tx/7612986b5ab99d3c23c5d0f5ae257ae73be6c5edac121b520fc1ed35bcad51b8) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [98db3e9f88…](https://stellar.expert/explorer/testnet/tx/98db3e9f881023b8b9300abfc1b79ef70703a3a9220a3eb4aa89e32f2ac14cd6) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [5ab8f67fc5…](https://stellar.expert/explorer/testnet/tx/5ab8f67fc5817b1c29270b75b44b5a9c4f5e99ef576fbb4042bef176e0c81957) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [7c65bff3c2…](https://stellar.expert/explorer/testnet/tx/7c65bff3c29a98e7c65bfc67307410e33882b1722ffb091cbe4a24a5f4efbd77) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [ffe5a9d796…](https://stellar.expert/explorer/testnet/tx/ffe5a9d796873470b3159aeaea6442c0174fbad7bf32c86cc6a8ad971a5b49a1) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [b06075385c…](https://stellar.expert/explorer/testnet/tx/b06075385c0a336ec136a3d98edff5e9b622bd3f028954be53ebfbaaf7007535) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [5c819d4519…](https://stellar.expert/explorer/testnet/tx/5c819d4519517fe14409174a22a94b721846a43e1eb4c1187d2212fda11d96a2) |
| La inmobiliaria aprueba al contrato por una tarifa más | `approve` | [72c288c939…](https://stellar.expert/explorer/testnet/tx/72c288c9391603d7358bcfc0fd5e793077849ab60fc6269f3158a144f27fb459) |
| Garantía abierta (500 USDC, un año): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [9b9221ee5b…](https://stellar.expert/explorer/testnet/tx/9b9221ee5b7d92b55359fb74431aa800814707a036fd843ab3cac1da484ec177) |
| Garantía abierta (500 USDC, un año): el inquilino aprueba al contrato por el monto | `approve` | [fe599719ed…](https://stellar.expert/explorer/testnet/tx/fe599719ed062d5e5cf9a0154bdd893ea6dcf403982be98478fc5ce4d558aa83) |
| Garantía abierta (500 USDC, un año): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [67a819428b…](https://stellar.expert/explorer/testnet/tx/67a819428bce069d07a805368186d3bbe2d6f636895b61dd3274f29418921285) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

Los casos del contrato anterior están en [`testnet-2026-12-09.md`](testnet-2026-12-09.md).
