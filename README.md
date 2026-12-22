<p align="center"><img src="docs/img/portada.png" alt="La portada de DepoVuelve: una ciudad al atardecer y un edificio con seis pisos encendidos. 100 USDC pasan a 102,47 en seis meses, con un ejemplo al 5 % por año" width="100%" /></p>

<p align="center">
  <a href="https://github.com/jfacundoayala/depovuelve/actions/workflows/contrato.yml"><img src="https://github.com/jfacundoayala/depovuelve/actions/workflows/contrato.yml/badge.svg" alt="Tests del contrato" /></a>
  <a href="https://github.com/jfacundoayala/depovuelve/actions/workflows/web.yml"><img src="https://github.com/jfacundoayala/depovuelve/actions/workflows/web.yml/badge.svg" alt="Tests y deploy de la web" /></a>
</p>

# DepoVuelve

Un vault en Stellar: invertís USDC, recibís shares y, cada vez que el vault rinde, tus shares valen más. Es la tarea final del Pura Vida Bootcamp, «Su propio vault».

**[Abrir la web](https://jfacundoayala.github.io/depovuelve/)** y tocar «Probar sin billetera»: no hay que instalar nada. Todo corre en Testnet, con USDC sin valor.

> **Un repo, dos tareas del bootcamp.** Semana 5 (Neko), «Su propio vault»: esta página. Semana 4 (KindFi), «Tu idea, con dinero adentro»: la garantía de un alquiler, punto por punto en **[docs/semana-4.md](docs/semana-4.md)**, con su [página de Transparencia](https://jfacundoayala.github.io/depovuelve/#/transparencia).

## Para verlo en dos minutos

¿Solo tenés uno? Está el **[video de 60 segundos](docs/vault.mp4)**. Muestra un 5 % por mes que la web ya no usa: hoy el ejemplo es 5 % por año.

¿Querés la historia entera? Está el **[video de dos minutos](docs/depovuelve.mp4)**: el problema del depósito, la garantía y el interés real en Blend. Y la **[presentación](docs/presentacion.pdf)**, de diez diapositivas ([PowerPoint](docs/presentacion.pptx), con notas).

1. Abrí la [web](https://jfacundoayala.github.io/depovuelve/) y mové los meses del simulador, sin firmar nada. La cuenta la hace el navegador: reparte un 5 % por año mes a mes. El contrato no sabe de meses; a los doce, el resultado es el mismo que con `accrue(5)`.
2. Tocá «Probar sin billetera», invertí 100 USDC y mirá tu posición. Son transacciones reales en Testnet. No la vas a ver subir en el momento, porque `accrue` lo corre solo el admin: una que sí subió está en el paso 4, y en la [pantalla de Blend](https://jfacundoayala.github.io/depovuelve/#/blend) la share sube sola.
3. En [Transparencia](https://jfacundoayala.github.io/depovuelve/#/transparencia) está cada movimiento de las garantías, con su enlace a Stellar Expert.
4. Comprobalo en la red: [una inversión de 100 USDC](https://stellar.expert/explorer/testnet/tx/5dc2c9b457977d7a22843c3f4f7f224fb2a91dfe29f452c6da900771461f3ff7) y [el `accrue(5)`](https://stellar.expert/explorer/testnet/tx/536fc07b241ef69c440cf69a8f9885dd8689899f8bb8e323991ab5d9076b0b97) que la llevó a 105.
5. La teoría, con las cuentas y los riesgos, está en **[docs/teoria.md](docs/teoria.md)**.

## La consigna, punto por punto

| Pide | Está en |
| :-- | :-- |
| Vault con depósito, retiro, shares, precio y `accrue` solo del admin | [`contracts/vault`](contracts/vault/src/lib.rs) |
| Otro contrato que invierte, con `#[contractclient]` y `try_` (si el vault falla, devuelve un error en vez de cortar) | [`contracts/inversor`](contracts/inversor/src/lib.rs) |
| Test: invertís, corre `accrue` y la posición sube | [`invierte_corre_accrue_y_la_posicion_sube`](contracts/inversor/src/test.rs) |
| Test: algo falla | [`si_el_vault_falla_la_plata_no_se_mueve`](contracts/inversor/src/test.rs) |
| Invertir y ver posición, precio y APY | [`Rendimiento.tsx`](frontend/src/pantallas/Rendimiento.tsx) |
| Video de 60 segundos: invertir, `accrue` y la posición sube | [`docs/vault.mp4`](docs/vault.mp4) |

## El vault

Con una cuenta conectada, el edificio muestra cuántas veces rindió el vault: cada `accrue` enciende un piso, y el APY lo cuenta como un año. En la portada, sin cuenta, los doce pisos son los meses del ejemplo: un año al 5 %.

<p align="center"><img src="docs/img/simulador.png" alt="Simulador de la web: 100 shares por 1,0246 son 102,47 USDC después de seis meses al 5 % por año" width="100%" /></p>

El ejemplo de la consigna, en tres pasos:

<p align="center"><img src="docs/img/ejemplo.png" alt="Depositás 100 y la share vale 1,00. Después de accrue(5) vale 1,05 y tu posición, 105. Con doce accrues se enciende todo el edificio." width="100%" /></p>

### Video

<p align="center"><a href="docs/vault.mp4"><img src="docs/img/vault.gif" alt="Se invierten 100 USDC, el admin corre accrue(5) en su terminal, se enciende un piso y la posición pasa a 105" width="100%" /></a></p>

**[Ver el video completo, 60 segundos](docs/vault.mp4)**. Las transacciones son reales, en Testnet: son las dos de la tabla. El `accrue` lo corre el admin desde su terminal. Las esperas de la red están aceleradas. La voz es sintética, en español de Costa Rica. Se grabó cuando la web contaba cada `accrue` como un mes: el 5 % por mes y los APY que muestra ya no se usan, porque daban un rendimiento irreal.

### Contratos en Testnet

| | |
| :-- | :-- |
| Vault | [`CACCLGAHXYM2I5UA3PKCEMTIZPXJN6DHN56YYZPWNYUOCXEVPAG3HGGV`](https://stellar.expert/explorer/testnet/contract/CACCLGAHXYM2I5UA3PKCEMTIZPXJN6DHN56YYZPWNYUOCXEVPAG3HGGV) |
| Inversor | [`CCWJDETRIPBZJLUT4REAKVOS3PCPFT75JOHJUOAMJ2JL4IHXXKJDAL3X`](https://stellar.expert/explorer/testnet/contract/CCWJDETRIPBZJLUT4REAKVOS3PCPFT75JOHJUOAMJ2JL4IHXXKJDAL3X) |
| Invertir 100 USDC | [ver la transacción](https://stellar.expert/explorer/testnet/tx/5dc2c9b457977d7a22843c3f4f7f224fb2a91dfe29f452c6da900771461f3ff7) |
| `accrue(5)`: la posición pasa a 105 | [ver la transacción](https://stellar.expert/explorer/testnet/tx/536fc07b241ef69c440cf69a8f9885dd8689899f8bb8e323991ab5d9076b0b97) |

### Cómo se mueve el dinero

```mermaid
flowchart LR
    I([Vos]) -- "invertir 100 USDC" --> N[Inversor]
    N -- "try_depositar" --> V[Vault]
    V -- "100 shares" --> N
    A([Admin]) -- "accrue(5): pone 5 USDC" --> V
    N -- "posición: 105 USDC" --> I
```

El admin pone el interés en USDC en la misma llamada. Por eso la ganancia que ves se puede retirar.

### Arquitectura

Seis contratos sin `upgrade`, una web estática y ningún servidor propio. En **[docs/arquitectura.md](docs/arquitectura.md)** están los diagramas, las reglas que se prueban, las decisiones con su costo y el camino a mainnet.

<p align="center"><img src="docs/img/rendimiento.png" alt="Pantalla del vault con 100 USDC invertidos: la posición, el edificio con cinco pisos encendidos, el formulario para invertir y, abajo, el precio por share y el APY estimado" width="100%" /></p>

### Qué puede salir mal

| Riesgo | Qué lo frena |
| :-- | :-- |
| El vault falla al invertir o al retirar | El inversor lo llama con `try_` y la red deshace la operación entera |
| Alguien infla el precio para sacarle plata al siguiente | Los activos van en una cuenta interna, y cada cuenta tiene 0 shares o al menos 1. [Encontramos el ataque](docs/teoria.md#3-el-ataque-de-inflación) en nuestra revisión, antes de desplegar |
| El vault informa un monto falso | Al retirar, el inversor paga lo que recibió de verdad |
| El admin desaparece | El vault deja de rendir. No puede pausar, cambiar el contrato ni tocar los depósitos |
| Circle congela el USDC | Nada: es un riesgo del token |

Qué cambiaría con un protocolo real detrás, en [docs/teoria.md](docs/teoria.md#6-qué-riesgos-hay-y-cuáles-se-sumarían).

### Qué es real y qué no

- **Real:** los contratos, las transacciones y el interés que paga el admin, en USDC de prueba.
- **Simulado:** el ritmo. Lo decide el admin; no hay un mercado detrás.
- **APY estimado:** cuenta cada `accrue` como un año, `precio^(1 / accrues) - 1`. Con un solo `accrue(5)` da 5 %. En la [captura de arriba](#arquitectura) da 2,58 % porque el vault ya llevaba cinco `accrue` y la share valía 1,1359: `1,1359^(1/5) - 1`. Es un supuesto para la simulación, no un rendimiento observado.
- **Sin auditoría externa.** Hay una [revisión propia](docs/auditoria.md) y un [modelo de amenazas](docs/amenazas.md).

## El mismo vault, con interés de un mercado

Hay un segundo vault, [`vault-blend`](contracts/vault-blend/src/lib.rs), que presta los USDC en [Blend](https://www.blend.capital/), un mercado de préstamos de Stellar. No tiene admin ni `accrue`: el interés lo pagan los que piden prestado, y la share sube sola. Corre en Testnet, con el USDC de prueba de Blend, que no es el de Circle ni vale plata. El contrato inversor es el mismo, sin cambiarle una línea.

<p align="center"><img src="docs/img/blend.png" alt="Pantalla de Blend: el precio de una share con diez decimales, el interés anual de hoy y cuánto hay depositado en el pool" width="100%" /></p>

**[Verlo en vivo](https://jfacundoayala.github.io/depovuelve/#/blend).** El interés cambia con los préstamos: el 21/12/2026 dio 10,62 % anual simple, extrapolado de dos lecturas separadas por 45 segundos. No dice cuánto rendiría en la red principal.

| | |
| :-- | :-- |
| Vault con Blend | [`CD3EXH7OJRNV2HDYJNIFDQZH6LN4IC7XZLHR24QLYIYDIAU3JOM3TNAK`](https://stellar.expert/explorer/testnet/contract/CD3EXH7OJRNV2HDYJNIFDQZH6LN4IC7XZLHR24QLYIYDIAU3JOM3TNAK) |
| Su inversor | [`CCKNBUISV3E63EKW3FJBV4M6BBHZAGS34EZ2K2EM4HGO6X6PO64NB4EW`](https://stellar.expert/explorer/testnet/contract/CCKNBUISV3E63EKW3FJBV4M6BBHZAGS34EZ2K2EM4HGO6X6PO64NB4EW) |
| Pool de Blend | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |

El vault y su inversor figuran verificados en Stellar Expert: su `.wasm`, el archivo compilado que corre en la red, lo compiló GitHub Actions desde este repo. Los 27 tests corren contra el contrato real de Blend, el mismo `.wasm` que está en Testnet.

Sigue los dos estándares de Stellar para esto: las shares son un token [SEP-41](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0041.md) y el vault habla [SEP-56](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0056.md), así que otra app lo puede usar sin código a medida. En la web se puede retirar todo o una parte.

Lo que se suma son riesgos: si casi todo está prestado hay que esperar para retirar, y si Blend sufre una pérdida la share baja. Por eso los depósitos de alquiler siguen en el otro vault.

## La garantía del alquiler

El proyecto del que sale el vault, hecho en la semana 4: el depósito de un alquiler en Costa Rica, guardado en un contrato. El inquilino deposita en el contrato y el dinero solo sale por las reglas que firmaron la inmobiliaria y el inquilino: si nadie reclama en el plazo firmado, 15 días por defecto, vuelve entero. Para descontar algo hay que reclamarlo por rubro, con prueba.

<p align="center"><img src="docs/img/garantias.png" alt="Pantalla Garantías: una ciudad de noche con una casa por cada garantía. La casa con luz tiene la plata guardada; debajo, la tarjeta de cada garantía con su monto y cómo se repartió" width="100%" /></p>

| Crear una garantía | Transparencia |
| :-: | :-: |
| <img src="docs/img/crear.png" alt="Formulario para crear una garantía, con un resumen al costado: la casa, el monto y la línea de tiempo de los plazos" /> | <img src="docs/img/transparencia.png" alt="Página Transparencia: lo guardado, el control de que las cuentas cierran y una barra con a dónde fue cada USDC" /> |

La consigna de esa semana, los contratos verificados y los casos en Testnet están en **[docs/semana-4.md](docs/semana-4.md)**. También hay documentos de [diseño](docs/diseno.md), [negocio](docs/negocio.md) y [marco legal en Costa Rica](docs/costa-rica.md).

### La garantía rinde en el vault

El contrato [`puente`](contracts/puente/src/lib.rs) une las dos tareas: el depósito del alquiler se invierte en el vault y lo que rinde es del inquilino. El propietario cobra solo lo que se le reconozca. En Testnet están la [garantía](https://stellar.expert/explorer/testnet/contract/CCORDH4PCUJUDX335IA7YAMHJWMT63PLITZBUNBSBPG2HC36SDNFAZCH) y el [puente](https://stellar.expert/explorer/testnet/contract/CCMOEKM5RRBPPG745N7BIZCZ23D6KJXI4SZUHVRL37ZDOORLUYUEK7IN), sobre el mismo vault de arriba. Está probado con los tres contratos reales en [`el_deposito_del_alquiler_rinde_en_el_vault_y_vuelve_con_ganancia`](contracts/puente/src/test.rs).

```mermaid
flowchart LR
    I([Inquilino]) -- "deposita 1.000" --> G[Garantía]
    G --> P[Puente] --> V[Vault]
    A([Admin]) -- "accrue(5)" --> V
    V -- "1.050 al terminar" --> P --> G -- "sin reclamos: 1.050" --> I
```

### Se puede elegir no invertir

Cada garantía dice si el depósito rinde en el vault o queda quieto en el contrato. Es parte de los términos: lo carga la inmobiliaria, lo firma el inquilino al depositar y después nadie lo cambia. Quieto no gana ni pierde. Lo que le pase al vault no toca a las garantías que eligieron no invertir: hay un [test](contracts/garantia/src/test.rs) donde el vault pierde casi todo y esas devuelven el 100 %.

### Los datos también pagan alquiler

En Stellar, lo que guarda un contrato paga renta por el tiempo que vive (su TTL, el plazo que le queda antes de archivarse). Si nadie la renueva, el dato se archiva: no se pierde, pero hay que pagar para restaurarlo. El máximo ronda los 180 días y un alquiler dura más. Por eso cada operación revisa los datos que toca y, si les quedan menos de 30 días, los renueva al máximo. Entre medio, cualquiera puede llamar a `extender` para hacer lo mismo con una garantía, sin mover plata.

## Cómo correrlo

La web, con Node.js 22:

```bash
cd frontend && npm install && npm run dev
```

Los 136 tests de los contratos, con Docker. Seis arman decenas o cientos de secuencias al azar para romper las [reglas del sistema](docs/arquitectura.md#lo-que-tiene-que-valer-siempre):

```bash
bash scripts/contratos.sh test
```

Los tests de la web:

```bash
cd frontend && npm test
```

Un control de los contratos publicados: que las cuentas cierren entre ellos y cuántos días de renta les quedan:

```bash
cd frontend && npm run salud
```

Tu propio vault en Testnet, con Docker y el [CLI de Stellar](https://developers.stellar.org/docs/tools/cli):

```bash
bash scripts/contratos.sh build    # compila los wasm
bash scripts/vault.sh cuentas      # cuentas de prueba con USDC
bash scripts/vault.sh desplegar    # vault e inversor
bash scripts/vault.sh recorrido    # invierte 100, corre accrue(5) y muestra la posición
bash scripts/blend.sh desplegar    # el vault que presta en Blend y su inversor
```

## Estructura

```
contracts/vault, inversor                   el vault y el contrato que invierte en él
contracts/vault-blend                       el vault que presta en Blend
contracts/puente                            invierte en el vault el depósito de la garantía
contracts/garantia, recibo, boveda-prueba   la garantía, su recibo y una bóveda para tests
frontend/                                   la web: React, Vite, Tailwind y Radix
scripts/                                    tests, despliegue y recorridos en Testnet
docs/                                       teoría, arquitectura, amenazas, auditoría, diseño, semana 4 y negocio
```

Código abierto, con licencia [MIT](LICENSE).

Hecho por Juan Facundo Ayala ([@jfacundoayala](https://github.com/jfacundoayala)), diciembre de 2026.
