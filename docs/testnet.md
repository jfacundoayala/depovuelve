# Casos en Testnet

Contrato: [`CBWCONQYGJMDOY37UVD35TSVO4XSZJTYL6OERKBVWGO5D5GY6TC7NWQT`](https://stellar.expert/explorer/testnet/contract/CBWCONQYGJMDOY37UVD35TSVO4XSZJTYL6OERKBVWGO5D5GY6TC7NWQT)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [57d97a559d…](https://stellar.expert/explorer/testnet/tx/57d97a559d14adf9f9227f0ee3d3ded77ef718ab7c3f6636952c446e0cf15878) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [bbe0dfc293…](https://stellar.expert/explorer/testnet/tx/bbe0dfc293e598f8c7635943a2882cd9421472301095819df97924c99ea699df) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [4a1d1b5086…](https://stellar.expert/explorer/testnet/tx/4a1d1b508641b77813a5fa726b495433d39cb7ed6c0f87726ae1fb3a646ee583) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [e1a604ca97…](https://stellar.expert/explorer/testnet/tx/e1a604ca97d0a837ef972c4af0564c76eeb1db086eadc52ee621a90e66fa49af) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [c8a6428faf…](https://stellar.expert/explorer/testnet/tx/c8a6428fafdf88aea233811130f7e38f33fb4f28f696a10e661e215fcc122705) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [502b2eacbb…](https://stellar.expert/explorer/testnet/tx/502b2eacbb75568599cbc19b1037fec409856bcc60595377a73184e347f8fefb) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [e350463472…](https://stellar.expert/explorer/testnet/tx/e3504634726ec2799f2e754aa5988870fa2209861cea422fae005a0f51d5041c) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [bbd6444039…](https://stellar.expert/explorer/testnet/tx/bbd64440395ae2ffb4c699d2f8ce6dbb09bb9d8b4a94dcdcea86b3c24044ad05) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [61307d171c…](https://stellar.expert/explorer/testnet/tx/61307d171ccef3d4d11458952b5cb17c4d87ee4ebbfcc7bd42470e27f8f13899) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [148b4345bc…](https://stellar.expert/explorer/testnet/tx/148b4345bc1ee0497a3435d9bf99bbe30e0e93ede5313fcab7fab5a116b8cae1) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [9c3e64ab7c…](https://stellar.expert/explorer/testnet/tx/9c3e64ab7c29d46c22250c6de34b942fdcb2c3f44d03daf418c3378f6aecaa61) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [c155bddaf9…](https://stellar.expert/explorer/testnet/tx/c155bddaf97c6369ca69484aec006eb910d5143c26c5067de455387a6e785d1b) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [ca20e01e5c…](https://stellar.expert/explorer/testnet/tx/ca20e01e5c1cf4ba56ddd01a005b2debd038b1ba2336598266afe08d991b6245) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [6b9f242f21…](https://stellar.expert/explorer/testnet/tx/6b9f242f21778230a595d1b081f9d33ffb4e3ccca1c01fc0069031d8ff16d11b) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [004dbb1abb…](https://stellar.expert/explorer/testnet/tx/004dbb1abb6ceb54918a67ef6b3b90dae5b5a7fb0941a3630bbeacb7b5d7d3ff) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [1d3dbdca32…](https://stellar.expert/explorer/testnet/tx/1d3dbdca32c6d4c374a51385e8115eb0265e155edac0286a6dd79a7d31d64d03) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [5fd863c320…](https://stellar.expert/explorer/testnet/tx/5fd863c3207ad81dc592f048a419dde9191150aaf7ed4cbc95acde3e9eeaf198) |
| Caso 2: el inquilino disputa | `disputar` | [b4b114a3f5…](https://stellar.expert/explorer/testnet/tx/b4b114a3f523d5a431dcae6a6d3300b2eb624a4ef50055b616b085e905ef95cc) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [f5b7376471…](https://stellar.expert/explorer/testnet/tx/f5b7376471d6e247da06063572a5742986fbbe710ff6b2902d5288b9b2a0a87a) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [847a721fa3…](https://stellar.expert/explorer/testnet/tx/847a721fa32dd11acbd73ccc6601f74307b2f1c6020152e5eef92cac7c68b4fb) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [2eb17175d9…](https://stellar.expert/explorer/testnet/tx/2eb17175d93fdd0e4a397440ab88bb6e8d94eb56f8a1f0638406da4921d655b9) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [1c117434cd…](https://stellar.expert/explorer/testnet/tx/1c117434cd4dd97c03a3306fb822bd0724324a4f8b1c7f822dffef5e74672904) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [5cd6882f30…](https://stellar.expert/explorer/testnet/tx/5cd6882f3093809a24d5e8bbcc42cd598edc1d7f5c66d551ca29976fbe129911) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [f058ae9651…](https://stellar.expert/explorer/testnet/tx/f058ae96511f05b2ddc94dadb6fd965d8c2834451b15e9fa442e4114a3ffe63b) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

Tres garantías tuvieron reclamo (casos 1 a 3) y dos pasaron por disputa (casos 1 y 2); la del
caso 4 volvió completa. El propietario queda en cero porque no firma al crear: el historial solo
anota a las cuentas que firmaron (ver `docs/auditoria.md`, M2).

## Resultado, leído del contrato al terminar

| | USDC |
| :-- | --: |
| Depositado | 2.500 |
| Devuelto a inquilinos | 2.170 |
| Pagado a propietarios | 330 (150 del acta, 100 del laudo y 80 del acuerdo) |
| Tarifas a la tesorería | 120 |
| Saldo del contrato | 0 |
| Recibos rDEPO en circulación | 0 |
