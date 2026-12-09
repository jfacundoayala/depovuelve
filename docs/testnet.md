# Casos en Testnet

Contrato: [`CCPKXPUXPQ5774Z6JI3XRQADDLUPYAFPA6QQZDMYAJIXCBEWSN37Q4OV`](https://stellar.expert/explorer/testnet/contract/CCPKXPUXPQ5774Z6JI3XRQADDLUPYAFPA6QQZDMYAJIXCBEWSN37Q4OV)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [9b73b5cdc0…](https://stellar.expert/explorer/testnet/tx/9b73b5cdc0288c13643f8e26fc12567622e864c860ca25056b983a318cbeb5ab) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [510a18de71…](https://stellar.expert/explorer/testnet/tx/510a18de71a7e7becb7578588a4565d10e44083cc98b2a249822f5bc87fd6944) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [4aa8ee9577…](https://stellar.expert/explorer/testnet/tx/4aa8ee9577c47e9df5a05772060180e3db5894b6dc608a8f09d7a4ad1bb73a89) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [949c0261eb…](https://stellar.expert/explorer/testnet/tx/949c0261eb65657ccf9364f1791e2c63679880d34f62d9081b91abe84342de6a) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [9abc42c4fc…](https://stellar.expert/explorer/testnet/tx/9abc42c4fc8b80a0b337b6c7eb344d1eedb8d5aa199733e22ac5f2d653841367) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [63819da624…](https://stellar.expert/explorer/testnet/tx/63819da6247c9b46a3642f467e18f1af6830b02db32cd9c2c4daa1f27ac155ba) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [9c1a3afbbe…](https://stellar.expert/explorer/testnet/tx/9c1a3afbbe68036564e56d2de3d47b69852b09fa241b7891b77639d8bd7bd32f) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [526861a8f0…](https://stellar.expert/explorer/testnet/tx/526861a8f0dd7e3c1cccf1d646d495adf413ecefbc3065d06a8ee5ba75a85665) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [7140f6cc4f…](https://stellar.expert/explorer/testnet/tx/7140f6cc4f235d781d93efd55652fe1dd5c0715825ea86dca0453753408a0453) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [f282861a0f…](https://stellar.expert/explorer/testnet/tx/f282861a0fe99e17e03edeaaf6e57f76d918115c6ac91350aa927804e9f2c3e5) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [898fcd9714…](https://stellar.expert/explorer/testnet/tx/898fcd97143b4a0796be32f3545076b0154d7bb12740be53dfd24908ff88136c) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [ac8f1c6fd8…](https://stellar.expert/explorer/testnet/tx/ac8f1c6fd8d928953a98d4054f196ad92fe2d6571a6528bf1aeb7193d0be21a4) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [52557ecd04…](https://stellar.expert/explorer/testnet/tx/52557ecd04d80d073b0cb1a757ec2a2d84adc9e05fa126df6dcb2079eaf3c1b2) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [58b4c8e8e0…](https://stellar.expert/explorer/testnet/tx/58b4c8e8e00799ba9acb66e13aeaec2f9e320dd6b8a498391a7c7f352e2ca230) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [a76db255dd…](https://stellar.expert/explorer/testnet/tx/a76db255dd3709af4fdd9bbb89d968e02b5a99183e6ee3d50dbb8a992ff9c0c6) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [5b6edd2b67…](https://stellar.expert/explorer/testnet/tx/5b6edd2b671b73acb459ffbda48d47419c0817d903615ef73753b25e57a31fe7) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [7845b95258…](https://stellar.expert/explorer/testnet/tx/7845b952585137636271eaa0589f4fc27154c464c22aed6aa2ed87a49f54ab9a) |
| Caso 2: el inquilino disputa | `disputar` | [9234f89ff1…](https://stellar.expert/explorer/testnet/tx/9234f89ff1bc040a81a6dfad3e16a71b899d900d56df0ab8e056154274570bee) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [1994430330…](https://stellar.expert/explorer/testnet/tx/199443033039b2ee32f704f69576e2d5f65da423e203139b48d65d837d4a0ae7) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [12a4395f9e…](https://stellar.expert/explorer/testnet/tx/12a4395f9e09164ce8da17cc26024100b613ab40f267048f15a910b2eb2766e7) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [93920137c9…](https://stellar.expert/explorer/testnet/tx/93920137c945012cf736ec9caa21b2a94b2a299245512889684a8efb190ebb62) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [40877f6770…](https://stellar.expert/explorer/testnet/tx/40877f6770fe064f4a3e484ef25bf9f68293129b863437894fafd28e45a66f9d) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [bf9a1d9e29…](https://stellar.expert/explorer/testnet/tx/bf9a1d9e29fc0d14b8f1bc96cf81e7b12396ad9d3971bcb95d72f64a2d2d3747) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [3c52b9cb69…](https://stellar.expert/explorer/testnet/tx/3c52b9cb699e39eb0ffe71059f9bf05a40a5befe05a1ffc61b2652f6467fd6c6) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

## Resultado, leído del contrato al terminar

| | USDC |
| :-- | --: |
| Depositado | 2.500 |
| Devuelto a inquilinos | 2.170 |
| Pagado a propietarios | 330 (150 del acta, 100 del laudo y 80 del acuerdo) |
| Tarifas a la tesorería | 120 |
| Saldo del contrato | 0 |
| Recibos rDEPO en circulación | 0 |
