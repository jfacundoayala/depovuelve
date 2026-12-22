# Diseño del contrato

Decisiones del 6/12/2026: el cliente que paga es la inmobiliaria; en una disputa interviene un
conciliador; se suman rendimiento, token recibo, acuerdo entre partes y tarifa al protocolo.

**Actualización del 7/12/2026: DepoVuelve apunta a Costa Rica.** El contrato no cambió. En la
web, el "mediador" se presenta como **conciliador** (Ley 7727, por ejemplo de una Casa de
Justicia) y el árbitro dicta un laudo definitivo, salvo nulidad o revisión (Ley 7727, arts. 58 y 64). En el código siguen los
nombres `mediador` y `mediacion`. Ver [costa-rica.md](costa-rica.md).

## Roles

| Rol | Quién es | Qué puede hacer |
| :-- | :-- | :-- |
| Administradora | La inmobiliaria (o el dueño, si alquila directo) | Crea la garantía, paga la tarifa, reclama con prueba, libera |
| Propietario | El dueño | Cobra lo que se reconoce por reclamo, acuerdo o acta. Puede ser la misma cuenta que la administradora |
| Inquilino | Quien pone la plata | Aprueba y deposita, acepta o disputa, firma acuerdos. Recibe el recibo |
| Mediador (conciliador) | Conciliador elegido al firmar, por ejemplo de una Casa de Justicia | Registra el reparto del acta de conciliación, con su huella. No decide por su cuenta |

**Corrección importante:** un conciliador no dicta un laudo. La conciliación termina con un
acta de acuerdo firmada por las partes, que en Costa Rica tiene efecto de cosa juzgada si cumple los
requisitos de ley (Ley 7727, arts. 9 y 12), o con un acta sin acuerdo. Por eso el mediador no "decide":
**registra en el contrato el reparto que las partes firmaron ante él**. El contrato guarda la huella del acta, pero
no comprueba esas firmas. Quien decide es un árbitro o
un juez.

## Qué fija el despliegue (inmutable, sin admin)

- `token`: USDC de Circle.
- `tarifa`: monto fijo en USDC por garantía (30 USDC en el despliegue de Testnet).
- `tesoreria`: cuenta que cobra la tarifa.
- `recibo_wasm`: el contrato del token recibo, que el contrato de garantías despliega en su propio
  constructor. Así queda probado en la cadena que solo él puede acuñar.
- `boveda` (opcional): estrategia de rendimiento. Ver abajo.
- `min_plazo`.

## Flujo del dinero

1. **Crear** (`administradora`): la tarifa entra al contrato con `approve` + `transfer_from` y
   queda retenida. Si la garantía se cancela antes del depósito, la tarifa vuelve.
2. **Depositar** (`inquilino`): el depósito entra con `approve` + `transfer_from`. En el mismo
   paso la tarifa pasa a la tesorería y se acuñan recibos al inquilino por el monto.
3. **Guardar**: la plata queda en el contrato o, si las partes eligieron invertir (`terminos.invertir`), en
   la bóveda (en Testnet, el vault propio). Lo carga la inmobiliaria, lo firma el inquilino al depositar y
   después no se cambia.
4. **Salidas**, cada una con su regla:
   - `liberar` (administradora): todo al inquilino.
   - `devolver_sin_reclamo` (cualquiera, al vencer el plazo): todo al inquilino.
   - `reclamar` (administradora, con prueba): lo no reclamado vuelve en el acto.
   - `aceptar_reclamo` (inquilino), o `ejecutar_reclamo_firme` (cualquiera, si el inquilino calla).
   - `proponer_acuerdo` / `aceptar_acuerdo` (propietario-administradora e inquilino): reparto
     firmado por los dos, con la huella del acuerdo.
   - `registrar_acta` (mediador): el reparto del acta de mediación, entre 0 y lo reclamado.
   - `sin_acuerdo` (mediador) o vence la mediación sin acta (`pasar_a_arbitraje`): pasa al árbitro.
   - `laudar` (árbitro), o `liquidar_sin_laudo` (cualquiera, si el árbitro no decide a tiempo).
5. Cada pago quema recibos por el mismo monto. **Invariante:** recibos en circulación = USDC
   guardado por garantías abiertas.

## Token recibo

- Token SEP-41 propio, por ejemplo `rDEPO`, con 7 decimales.
- Lo acuña solo el contrato de garantías, que lo despliega en su constructor.
- **No es transferible**: `transfer`, `transfer_from` y `approve` fallan. Es un comprobante, no un
  activo para negociar.
- Sirve para que el inquilino vea en su billetera cuánto tiene guardado, y para la transparencia:
  el total emitido tiene que coincidir con el saldo guardado.

## Rendimiento

- **Es opcional.** Cada garantía elige en sus términos si el depósito se invierte. Si no, queda quieto en el
  contrato: no gana ni pierde, y lo que le pase al vault no lo toca.
- En Testnet **no se puede usar Blend** con el USDC de Circle: el USDC de los pools de prueba de Blend es otro
  token (`CAQC…RCJU`, de `blend-capital/blend-utils/testnet.contracts.json`). El de Circle es `CBIE…DAMA`.
- El contrato trae la lógica de rendimiento detrás de una interfaz de bóveda
  (depositar y retirar por cuotas). Los tests la prueban con una bóveda de prueba. En Testnet, el
  contrato `puente` la conecta con el vault propio (rendimiento simulado). La integración real con
  Blend en mainnet queda en la hoja de ruta.
- Reglas, si se invierte: el interés es **del inquilino**, porque es su plata. Si el vault pierde, la pérdida
  también es del inquilino, hasta su parte. El propietario cobra primero lo que se le reconoce.
  Esto se avisa al firmar.

## Disputa: acuerdo → mediación → árbitro

```mermaid
stateDiagram-v2
    [*] --> Creada: crear (tarifa retenida)
    Creada --> Cancelada: cancelar (vuelve la tarifa)
    Creada --> Activa: approve + depositar (recibos)
    Activa --> Cerrada: liberar / sin reclamo a tiempo
    Activa --> Reclamada: reclamar con prueba (lo no reclamado vuelve)
    Reclamada --> Cerrada: aceptar / sin respuesta / acuerdo
    Reclamada --> EnMediacion: disputar
    EnMediacion --> Cerrada: acuerdo de las partes / acta del mediador
    EnMediacion --> EnArbitraje: acta sin acuerdo / vence la mediación
    EnArbitraje --> Cerrada: acuerdo / laudo del árbitro
    EnArbitraje --> Cerrada: vence el arbitraje → todo al inquilino
```

- **Mediador o conciliador** (elegido al firmar): `registrar_acta(id, al_propietario, hash)` carga el
  reparto que las partes firmaron ante él, entre 0 y lo reclamado. Con `sin_acuerdo(id, hash)`
  certifica que no hubo acuerdo y pasa al arbitraje sin esperar.
- **Árbitro** (pactado en la cláusula arbitral; en Costa Rica, Ley 7727, arts. 18 y 58): `laudar(id, al_propietario, hash)`,
  entre 0 y lo reclamado. Si no decide a tiempo, todo vuelve al inquilino. Su plazo corre desde que vence
  la conciliación; si el caso le llega tarde, igual tiene 7 días (o su plazo entero, si es más corto).
- **Acuerdo de las partes**: en cualquier momento después del reclamo, una parte propone
  `(al_propietario, hash)` y la otra lo acepta con los mismos valores. Una propuesta nueva reemplaza
  a la anterior.
- **Por qué el árbitro y no "vuelve al inquilino"**: si la mediación fallaba y todo volvía al
  inquilino, cualquier inquilino podía disputar sin razón y esperar. Con el árbitro hay siempre una
  decisión de fondo, y la salida por defecto (si el árbitro falla) sigue protegiendo a quien puso
  la plata.

## Qué queda fuera

- Los depósitos de alquiler en Blend: Testnet no tiene un pool con el USDC de Circle. El segundo vault, `vault-blend`,
  sí presta ahí, con el USDC de prueba de Blend, y es aparte.
- Lista de mediadores o árbitros habilitados: requeriría un administrador. Se eligen por contrato.
- Varios activos: solo USDC.
