# Casos en Testnet

Contrato: [`CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH`](https://stellar.expert/explorer/testnet/contract/CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH)

| Paso | Llamada | Transacción |
| :-- | :-- | :-- |
| La inmobiliaria aprueba al contrato por cuatro tarifas | `approve` | [514557c92c…](https://stellar.expert/explorer/testnet/tx/514557c92c04bfa69b72995ab6905fe55681324f8d22e09a18736a5a1dc3052c) |
| Caso 1 (1.200 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [ada15074cf…](https://stellar.expert/explorer/testnet/tx/ada15074cf28ea90f48dfd62a320a95079671d45580ede20bf1f2f7111eff7cf) |
| Caso 1 (1.200 USDC): el inquilino aprueba al contrato por el monto | `approve` | [32c658781c…](https://stellar.expert/explorer/testnet/tx/32c658781cd653f9bb3a51b18ccf333541e4943966072f68f46dcaddcd46a419) |
| Caso 1 (1.200 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [adddd4065b…](https://stellar.expert/explorer/testnet/tx/adddd4065b762d47bceb891923020780d01b6622024a98c90fd179e82a4dc7bc) |
| Caso 2 (600 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [c97e8212fc…](https://stellar.expert/explorer/testnet/tx/c97e8212fcae64ce7d9f32f35c89118472d3ff36b457d111fbb4164312a38f40) |
| Caso 2 (600 USDC): el inquilino aprueba al contrato por el monto | `approve` | [e29e6634a8…](https://stellar.expert/explorer/testnet/tx/e29e6634a8600cab7e0edcf858c245ee1ff8c20867d30af56a635dcc697204f9) |
| Caso 2 (600 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [15c93194ac…](https://stellar.expert/explorer/testnet/tx/15c93194ac3f2dd306f4f85a9f3f3f74a290ca54a2b7c837d11a895accd195a1) |
| Caso 3 (400 USDC, sin invertir): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [e3e3767d3f…](https://stellar.expert/explorer/testnet/tx/e3e3767d3f576c62c86a0656da9f26d0837465aaf18f1a59c83422cc946345ee) |
| Caso 3 (400 USDC, sin invertir): el inquilino aprueba al contrato por el monto | `approve` | [77a39551cd…](https://stellar.expert/explorer/testnet/tx/77a39551cda68fcd9beaafe42b5c593c69837be890c68901be59c14350d1c9cf) |
| Caso 3 (400 USDC, sin invertir): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [36ea9e1d6e…](https://stellar.expert/explorer/testnet/tx/36ea9e1d6e8880d4867b9d49fad68d897dfc844aa4445b85a9a83dd2dbecd4b9) |
| Caso 4 (300 USDC): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [4a0691fb0f…](https://stellar.expert/explorer/testnet/tx/4a0691fb0fdd84281b0d4eb30f9403b47901014d4c45e8f21f5918959d254aaf) |
| Caso 4 (300 USDC): el inquilino aprueba al contrato por el monto | `approve` | [50b04aa612…](https://stellar.expert/explorer/testnet/tx/50b04aa612f833765dda24cff55f9cdbc7cf40c3db182695559e558ec9c026bd) |
| Caso 4 (300 USDC): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [6692ca121b…](https://stellar.expert/explorer/testnet/tx/6692ca121b3839b9919d94b9b125af7a9d8d8abafe11169d8a44cd79fa67419c) |
| Caso 4: el inquilino propone una fecha | `proponer_fin` | [8aecb85a5b…](https://stellar.expert/explorer/testnet/tx/8aecb85a5bfccc12c5bff2f9cb1fceca926b4ae23f0cba015131d72bd0d9c35e) |
| Caso 4: la inmobiliaria la rechaza | `cancelar_fin` | [2b612108f1…](https://stellar.expert/explorer/testnet/tx/2b612108f1df64d591671c6c472fe0206c2001b5692706eafa3239b49328e9ae) |
| Caso 4: el inquilino propone salir antes | `proponer_fin` | [fbe327d233…](https://stellar.expert/explorer/testnet/tx/fbe327d23376a722c45f2af9593b06dba81771cb49ce53df14c53d8bfb18c478) |
| Caso 4: la inmobiliaria firma la misma fecha | `aceptar_fin` | [63b416c46c…](https://stellar.expert/explorer/testnet/tx/63b416c46c38919b336778f46e268d2591fea94e7969155c0482443201b66226) |
| El vault rinde 1 %: los depósitos guardados valen más | `accrue` | [d1f95d5940…](https://stellar.expert/explorer/testnet/tx/d1f95d5940141075f419c61875324b4041b805d10d837efe4be473863d209309) |
| **Intruso:** el inquilino intenta transferir su recibo | `transfer` | Rechazado |
| **Intruso:** el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria | `liberar` | Rechazado |
| Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante) | `reclamar` | [3665a195dc…](https://stellar.expert/explorer/testnet/tx/3665a195dcb36636a8bd6b5f0418ba71e9886349ffdb249800027cadba8d9eb7) |
| Caso 1: el inquilino disputa y empieza la conciliación | `disputar` | [9623ded896…](https://stellar.expert/explorer/testnet/tx/9623ded8960de61abe7f453f359de583e22a639a166bacff7fba2517dbcf85e9) |
| Caso 1: el conciliador registra el acta: 150 al propietario | `registrar_acta` | [d1d3c75da5…](https://stellar.expert/explorer/testnet/tx/d1d3c75da54c1a56105bcebc84eab02d03756c86d2d9fcfa97ef74349fd97f5c) |
| Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100 | `reclamar` | [6a7fa7dc66…](https://stellar.expert/explorer/testnet/tx/6a7fa7dc6626568910a5285ec46cd3817382d5ca7e8cdc9dbc5bc38470885296) |
| Caso 2: el inquilino disputa | `disputar` | [8baebb1451…](https://stellar.expert/explorer/testnet/tx/8baebb1451b6e6e9f7010b4294a461810197ee9c4b678a9cad69f4134d726e74) |
| Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro | `sin_acuerdo` | [59fb23e4df…](https://stellar.expert/explorer/testnet/tx/59fb23e4df5f90d011be3012086c064266a5448dbc68cd3b593bbd4cc2218d4c) |
| **Intruso:** el propietario intenta laudar en su favor | `laudar` | Rechazado |
| Caso 2: el árbitro lauda 100 para el propietario | `laudar` | [2672417aa5…](https://stellar.expert/explorer/testnet/tx/2672417aa5350266b9af21181df9e665cbda783b3919f90f960dcc78789d2cfe) |
| Caso 3: reclamo de 200 por daños con prueba | `reclamar` | [f3dde9e726…](https://stellar.expert/explorer/testnet/tx/f3dde9e726d886d436b0df47f12b3e6c133b1a68922d4f205136edcbb4d2472c) |
| Caso 3: el inquilino propone un acuerdo: 80 al propietario | `proponer_acuerdo` | [6c1a2d3549…](https://stellar.expert/explorer/testnet/tx/6c1a2d35497c231994016b16722eb0fefab90e486eb21e44843b94b5254d3f27) |
| Caso 3: la inmobiliaria acepta el mismo acuerdo | `aceptar_acuerdo` | [811f55c85a…](https://stellar.expert/explorer/testnet/tx/811f55c85ac8729ab2cfe6dc8c814200467f429a19bc0c81d8296377d19970bc) |
| Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó | `devolver_sin_reclamo` | [04a28386db…](https://stellar.expert/explorer/testnet/tx/04a28386db137bbe58534a2bb1065ba4bfac22351498aa2932694570b7621c10) |
| La inmobiliaria aprueba al contrato por una tarifa más | `approve` | [53ad0367d3…](https://stellar.expert/explorer/testnet/tx/53ad0367d387c1c431853d970c5671841d38e29b1d93bacb30ee7c96229dad4a) |
| Garantía abierta (500 USDC, un año): la inmobiliaria crea la garantía y paga la tarifa | `crear` | [d0fc23fb2f…](https://stellar.expert/explorer/testnet/tx/d0fc23fb2f21e351cd727e3b09e581e24b8e9fd876f990e8f92ad879180fa983) |
| Garantía abierta (500 USDC, un año): el inquilino aprueba al contrato por el monto | `approve` | [d1f72d8e5b…](https://stellar.expert/explorer/testnet/tx/d1f72d8e5beb842b6ddd1cd228c2e09ae9aff6fe77817d40531a009eae7e394e) |
| Garantía abierta (500 USDC, un año): el inquilino deposita (transfer_from) y recibe rDEPO | `depositar` | [1608d4ad13…](https://stellar.expert/explorer/testnet/tx/1608d4ad13dd47ddb7d26c0c771956f0dc1445f3853c59faa140b1ad1eb9550f) |

## Historial que dejaron los cuatro cierres

- `gu-inquilino`: `{"como_dueno":0,"como_inquilino":4,"con_reclamo":0,"devueltas_completas":1,"disputas":2}`
- `gu-inmobiliaria`: `{"como_dueno":4,"como_inquilino":0,"con_reclamo":3,"devueltas_completas":0,"disputas":2}`
- `gu-propietario`: `{"como_dueno":0,"como_inquilino":0,"con_reclamo":0,"devueltas_completas":0,"disputas":0}`

Los casos de los contratos anteriores: [21/12/2026, v2.0.0](testnet-2026-12-21.md), [20/12/2026](testnet-2026-12-20.md) y [9/12/2026](testnet-2026-12-09.md).
