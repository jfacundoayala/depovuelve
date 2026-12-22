# Modelo de amenazas

Sigue el método STRIDE, como propone la [guía de Stellar](https://developers.stellar.org/docs/build/security-docs/threat-modeling). Es una revisión propia, no una auditoría externa. Los hallazgos están en [auditoria.md](auditoria.md).

## Qué se protege y de quién

```mermaid
flowchart LR
    subgraph z1["Zona 1: la persona"]
        A([Inversor o inquilino])
        K[(Su clave)]
    end
    subgraph z2["Zona 2: la web, no confiable"]
        W[Web estática]
        X[Stellar Expert y RPC]
    end
    subgraph z3["Zona 3: contratos, sin upgrade"]
        N[Inversor / Garantía]
        P[Puente]
        V[(Vault: USDC y shares)]
    end
    subgraph z4["Zona 4: terceros con permisos"]
        D([Admin del vault])
        C([Circle, emisor del USDC])
    end
    A -- "1. pide" --> W
    K -- "2. firma" --> W
    W -- "3. transacción firmada" --> N
    X -- "4. lecturas" --> W
    N -- "5. invierte" --> P --> V
    N --> V
    D -- "6. accrue" --> V
    C -. "7. puede congelar" .-> V
```

Lo que importa es el USDC guardado y que las reglas de salida se cumplan. La web no es de confianza: aunque la reemplacen, los contratos exigen la firma de cada persona.

## Amenazas

| | Amenaza | Qué la frena | Lo que queda |
| :-- | :-- | :-- | :-- |
| **S** Suplantar | Retirar o reclamar en nombre de otro | `require_auth` de la cuenta afectada en cada función que mueve plata. Tests de intruso en los contratos | Si alguien pierde su clave, el contrato no la puede recuperar |
| **S** | Hacerse pasar por el admin y llamar a `accrue` | `require_auth` del admin fijado al desplegar | El admin es una sola cuenta. Solo puede sumar plata |
| **T** Alterar | Inflar el precio por share con una donación o con el redondeo | Cuenta interna de activos, mínimo de 1 share por cuenta y redondeo a favor del vault. Pruebas al azar | Diferencias de una o dos unidades mínimas (0,0000001 USDC) por operación, al precio de hoy |
| **T** | Un vault que informa montos falsos | El inversor paga según su saldo real, y la garantía usa el USDC que llegó de verdad | Un vault malicioso podría quedarse con lo invertido: queda fijo al desplegar y hay que elegirlo bien |
| **T** | Una web falsa que cambia los datos de la transacción | La billetera muestra lo que se firma, y los contratos exigen los mismos términos a las dos partes | Quien firma sin leer sigue expuesto |
| **R** Negar | «Yo no acepté ese reclamo» | Cada paso es una transacción firmada con su evento, y las pruebas dejan su huella SHA-256 | La huella prueba que el archivo es ese, no que lo que dice sea cierto |
| **I** Filtrar | Datos personales en la cadena | Solo se guardan montos, cuentas y huellas. Nunca nombres ni archivos | Los montos y las cuentas son públicos |
| **I** | Robo de la clave de «Probar sin billetera» | Es una clave de Testnet, sin valor, que no sale del navegador | No se debe usar ese modo con plata real |
| **D** Trabar | Una parte que no contesta | Cada etapa tiene un plazo y una salida que ejecuta cualquiera | |
| **D** | Un pago que no puede entrar y frena el cierre | `try_transfer`: el pago queda retenido y el cierre sigue | Ver P-01 en la auditoría |
| **T** | Una pérdida del vault se lleva los depósitos de los alquileres | Cada garantía elige si se invierte, y lo firman las dos partes. Las que no invierten tienen su plata en el contrato, aparte | Quien elige invertir acepta el riesgo del vault |
| **S** | Mover las shares de otro en el vault de Blend | `require_auth` de quien opera y, si no es el dueño, un permiso con monto y vencimiento (`approve`) | Quien da un permiso grande confía en esa cuenta hasta que vence |
| **D** | El pool de Blend queda sin plata libre | El retiro se rechaza entero y las shares quedan como estaban. Se puede retirar una parte | Hay que esperar a que devuelvan. Los alquileres no se invierten ahí |
| **D** | Los datos se archivan por falta de renta | Las operaciones renuevan el plazo, y `extender` lo renueva cualquiera. `npm run salud` avisa cuántos días quedan | Lo archivado se restaura pagando |
| **D** | Circle congela el contrato | Nada: es una propiedad del USDC | Riesgo aceptado del token |
| **E** Escalar | Cambiar las reglas después del depósito | No hay `upgrade`, ni pausa, ni admin en la garantía | Un error no se puede parchar en el mismo contrato |
| **E** | Acuñar recibos por fuera | Solo el contrato de garantías, que despliega el recibo en su constructor | |

## Dependencias

- **Web:** `npm audit` marca avisos en librerías que trae el kit de billeteras (`@creit.tech/stellar-wallets-kit`), por sus conectores para otras redes. Hoy no hay una versión del kit que los resuelva sin volver a la 1.x. El kit se baja solo al tocar «Conectar».
- **Contratos:** ninguna de las librerías con vulnerabilidades conocidas (`cargo audit`) entra en el `.wasm`. El detalle, en la [sección 12](auditoria.md#12-librerías-accesibilidad-y-sep-56-21122026) de la auditoría.
- **Claves:** `gitleaks` revisa toda la historia del repo en cada cambio.

## Lista del Stellar Community Fund para estar listo para auditar

La [lista](https://stellar.gitbook.io/scf-handbook/supporting-programs/audit-bank/audit-readiness-checklist) pide, además del financiamiento, lo siguiente:

| Pide | Está en |
| :-- | :-- |
| Repo ordenado | [arquitectura.md](arquitectura.md) |
| Tests de integración, y que se hayan corrido | Contratos reales conectados en [`puente`](../contracts/puente/src/test.rs), casos en [Testnet](testnet.md) y `npm run salud` |
| Modelo de amenazas | Este documento |
| Diagrama de flujo de datos con límites de confianza | Arriba |
| Informe de una herramienta de escaneo | Scout, en la [auditoría](auditoria.md) |
| Plan para lo que quedó pendiente | [Camino a mainnet](arquitectura.md#camino-a-mainnet) |
