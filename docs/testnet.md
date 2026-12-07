# Casos en Testnet

Contrato: [`CCM7SSNFNWHLIAVOX3KQDZEY5YN2LONAUBQXSPB4WWXVEBMKRRM76M6Z`](https://stellar.expert/explorer/testnet/contract/CCM7SSNFNWHLIAVOX3KQDZEY5YN2LONAUBQXSPB4WWXVEBMKRRM76M6Z)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [395001b6ce…](https://stellar.expert/explorer/testnet/tx/395001b6ce49889c4d8921b4844a4504f2de2107a2ca8076858fea3fb950f2fe) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [f07da23fac…](https://stellar.expert/explorer/testnet/tx/f07da23fac083d398fdb5d00dba52e8a907c024e1e4ddcd368b445f4a611e9fb) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [1914beb742…](https://stellar.expert/explorer/testnet/tx/1914beb742fb64a8d32376165554ea516e710d3f4e61457d59134e3c4ac7ec0e) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [4d6a638904…](https://stellar.expert/explorer/testnet/tx/4d6a6389045066926bf75996ce59e8e589cd7204a4d3906c83e5a9ad26413552) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [5719d56ff1…](https://stellar.expert/explorer/testnet/tx/5719d56ff1b1fb88334ea54b644c814a87354145684c57f5a248e7f43e6499d6) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [0b5acaa4fe…](https://stellar.expert/explorer/testnet/tx/0b5acaa4fee6cd350bb9bdaf6d41e679e6304ae48360ef2c5c727f8a01497c82) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [b4e8bdee08…](https://stellar.expert/explorer/testnet/tx/b4e8bdee081d8d6dea2251a4177eb0e475be4e060e9039e2e12aff829c778a7a) |
| Caso 3 (400 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [64f65760a2…](https://stellar.expert/explorer/testnet/tx/64f65760a29d92d8fa4a176980b5cd141d8ccc6619275451712ef161e19bcf63) |
| Caso 3 (400 USDC): el inquilino aprueba al contrato por el monto | `approve` | [d7a825ecc5…](https://stellar.expert/explorer/testnet/tx/d7a825ecc57b74ec74ead72b2dc357e1501a1bfcd1c77ed0a4122d3570ad64a7) |
| Caso 3 (400 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [d144b31fd3…](https://stellar.expert/explorer/testnet/tx/d144b31fd3187dd470b8b95318bd58c79c5689ecce5ba7f765745f2da80670c5) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [9738fcb49a…](https://stellar.expert/explorer/testnet/tx/9738fcb49a3794d30af69f0df26eea23bf02ef3ec39e34608b08be68533f4da3) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [35f09c0be4…](https://stellar.expert/explorer/testnet/tx/35f09c0be4c16455b2a065162e160d27d59c91f758fe63cb7c7317d8679b911f) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [986795ddfe…](https://stellar.expert/explorer/testnet/tx/986795ddfea1f83d452a5d66fec61096b3c89d10c4df5d5189186df292124ce0) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [0f22672d41…](https://stellar.expert/explorer/testnet/tx/0f22672d419886f0052c003e9395499377e8ffbf5e63ae2fcef7a3906c03f25a) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [c4c96ef5c0…](https://stellar.expert/explorer/testnet/tx/c4c96ef5c0c6f46adc858c3d3d64a5fe8fe664c81c66410ce776ffd9d7c03c27) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [6316f3f70b…](https://stellar.expert/explorer/testnet/tx/6316f3f70b787ea35a87630e3e74d2d9a4ddb0fbf3d8ee1e003b6bed55d33c3c) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [2fd49e2457…](https://stellar.expert/explorer/testnet/tx/2fd49e245707f87f99cfab69ef4755fca72136b5b1773788ad0d91af12ba38a1) |
| Caso 2: el inquilino disputa | `disputar` | [3bc12ec19f…](https://stellar.expert/explorer/testnet/tx/3bc12ec19f6687994bc2169a04b0641cb812a22e8bed0feb2c13dace4285b2fc) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [0a715ddd54…](https://stellar.expert/explorer/testnet/tx/0a715ddd540209b8cde93e0806699bdaf7cbb0f8f8ccf44acbf39ea5c233fbd7) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [2617bf5841…](https://stellar.expert/explorer/testnet/tx/2617bf5841a784d87c301ba0439cc2c9e9355cd90375325ed51643bcd9de19a2) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [8609698f0f…](https://stellar.expert/explorer/testnet/tx/8609698f0fdef4024548d59c0ed7f75861d6ced1cb0d5c7ef7354ea1b5470397) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [5a7f1e8437…](https://stellar.expert/explorer/testnet/tx/5a7f1e843789055db3b7eb985c8b547b6c4b112c13d594c38a0d7b20d1edff96) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [cb29ad07d4…](https://stellar.expert/explorer/testnet/tx/cb29ad07d4ee7d86aeae8e44c13d5df34ce25a7c9928cafbf2778ec1ffa108c8) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [7273a993cb…](https://stellar.expert/explorer/testnet/tx/7273a993cb0ff25d242affade95b37415cf2393ff49e8b1c4489238268f93ba8) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`

Tres garantías tuvieron reclamo (casos 1 a 3) y dos pasaron por disputa (casos 1 y 2); la del
caso 4 volvió completa.

## Resultado, leído del contrato al terminar

| | USDC |
| :-- | --: |
| Depositado | 2.500 |
| Devuelto a inquilinos | 2.170 |
| Pagado a propietarios | 330 (150 del acta, 100 del laudo y 80 del acuerdo) |
| Tarifas a la tesorería | 120 |
| Saldo del contrato | 0 |
| Recibos rDEPO en circulación | 0 |
