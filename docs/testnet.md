# Casos en Testnet

Contrato: [`CDKIJEGTDWCPPVT5MQDAUTXELG2B3BTVOYCG3T7D3EQ2VTTJFJXYEWHP`](https://stellar.expert/explorer/testnet/contract/CDKIJEGTDWCPPVT5MQDAUTXELG2B3BTVOYCG3T7D3EQ2VTTJFJXYEWHP)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [2ae6cf3963…](https://stellar.expert/explorer/testnet/tx/2ae6cf3963c279b2b1b3e7d4f08c495cb2b212d6242a77ce8f23f6f4d6775713) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [84da2f966b…](https://stellar.expert/explorer/testnet/tx/84da2f966bb85c114c6afbece96f56050f7cadd25c44f612245d6ba1bfe9a3ed) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [249c03a110…](https://stellar.expert/explorer/testnet/tx/249c03a110bb21f4047dc71a751eca02198e46b49753f13a6acb8f75065bbb6b) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [5d590ad4ff…](https://stellar.expert/explorer/testnet/tx/5d590ad4ffcd800233382898ed14142ca982a4695beae92ff7802bbede6a0b6a) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [73a09c8069…](https://stellar.expert/explorer/testnet/tx/73a09c80698ee611736ab5ff1fe0205a02e41084012fa78cb5882d1ab5ccf420) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [80a4836ab8…](https://stellar.expert/explorer/testnet/tx/80a4836ab8e1cf506059206074ea18175b2dab7dd0d253c367fc53e9177dac4b) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [114df7f098…](https://stellar.expert/explorer/testnet/tx/114df7f0986a233ca9692c9c2c5fd72cba108b623ce34b0e01e007b6396445bf) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [b5946c0893…](https://stellar.expert/explorer/testnet/tx/b5946c08931d35fad4232dfffcbcb0e4a9f14058aeb59a153eb2b833e46767e9) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [2f2f7f9935…](https://stellar.expert/explorer/testnet/tx/2f2f7f9935754c7e9bb32fddda041a2de033fb82e594b092b830870e1814da11) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [0ce109eddb…](https://stellar.expert/explorer/testnet/tx/0ce109eddb6d35e99a4136d6d6212b2117c3b680d8f2652cce24a0d1e8373e4b) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [ac06195bb6…](https://stellar.expert/explorer/testnet/tx/ac06195bb6c954c633936cb7821832170751f92bb9b1415c3d8cd2284a234a59) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [792cfbde5a…](https://stellar.expert/explorer/testnet/tx/792cfbde5a4ae19ddf6b7f2f598c416b3be3531f191f9ada6d1c3a3bf45141fd) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [3f0915fbe3…](https://stellar.expert/explorer/testnet/tx/3f0915fbe31bfb7de0da0162b07da8443bf0c200d6c98e25e38f10e848ef9db6) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el mediador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 con la huella de la prueba (900 vuelven al instante) | `reclamar` | [62f00df1ca…](https://stellar.expert/explorer/testnet/tx/62f00df1cacff67351625faf8e5d53c282408daa396a53813c287a9b67b151e2) |
| Caso 1: el inquilino disputa y empieza la mediación | `disputar` | [66af8a7575…](https://stellar.expert/explorer/testnet/tx/66af8a7575a716610486428657e0143cbda3a65a5bc9a2b3dcf876e511187f0e) |
| Caso 1: el mediador registra el acta: 150 al propietario | `registrar_acta` | [534757e1ed…](https://stellar.expert/explorer/testnet/tx/534757e1edf90c5e4d83f2ee2db3e51e36f37eeaa9292ec3b036fb6aef8a4033) |
| Caso 2: reclamo de 400 con prueba | `reclamar` | [80a089343b…](https://stellar.expert/explorer/testnet/tx/80a089343b26a7988e99c34b3f53e81ecc2af73af812d3279dc43be446ab1675) |
| Caso 2: el inquilino disputa | `disputar` | [964324cb69…](https://stellar.expert/explorer/testnet/tx/964324cb690e08aac500592ff2b20cbb352307bb014611920ba85a05a6dcc465) |
| Caso 2: el mediador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [e8501b3248…](https://stellar.expert/explorer/testnet/tx/e8501b3248dbaac5e2a4d8e627943c1713c28d1b7e6356bd2b553a6356265f86) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [f0656e84ee…](https://stellar.expert/explorer/testnet/tx/f0656e84ee984acb9d7c11194d5ccd0272f7ca04df5cdf3445fbbb6d9d52648d) |
| Caso 3: reclamo de 200 con prueba | `reclamar` | [089dacfd2e…](https://stellar.expert/explorer/testnet/tx/089dacfd2e6b2d6fb9d06fd79d8b85798fa1b7cf8140cece2285ca3825eadb26) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [aa94e2b44e…](https://stellar.expert/explorer/testnet/tx/aa94e2b44e2db9e87c07ce0bb5f8a1b4434fcbcc2cf807ca1e4e21b85d0b9a7d) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [e3140978c6…](https://stellar.expert/explorer/testnet/tx/e3140978c68b8c742d1f99fe56a46aeee3b77e060e1a633b9929a6ddf2aab9db) |
| Caso 4: un tercero devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [ca93a2b602…](https://stellar.expert/explorer/testnet/tx/ca93a2b6028bdc01afccdc9d753151c3e6c6c9e21baa421af557d59b2be4fc42) |

## Resultado

Leído de la red al terminar, el 7/12/2026:

| | USDC |
| :-- | --: |
| Depositado por el inquilino (4 garantías) | 2.500 |
| Devuelto al inquilino | 2.170 |
| Pagado al propietario (150 acta + 100 laudo + 80 acuerdo) | 330 |
| Tarifas a la tesorería (4 × 30) | 120 |
| Saldo del contrato | 0 |
| Recibos rDEPO en circulación | 0 |

Recibo rDEPO: [`CDFDFVHPZMFOYJ23O3R3YFLWFNG3LG3CYCWI6455R3AZ7LHHBMRUSUGP`](https://stellar.expert/explorer/testnet/contract/CDFDFVHPZMFOYJ23O3R3YFLWFNG3LG3CYCWI6455R3AZ7LHHBMRUSUGP). Lo desplegó el contrato de garantías desde su constructor y es su único admin.
