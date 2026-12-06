# SPEC · Garantía de alquiler en USDC (nombre a definir)

Tarea "Tu idea, con dinero adentro" del Pura Vida Bootcamp. Entrega: jueves 10/12/2026, 19:00.

## Problema

En Argentina, desde el DNU 70/2023, el artículo 1196 del Código Civil y Comercial deja que las
partes fijen libremente el monto y la moneda del depósito en garantía, y también "la forma en
que serán devueltas al finalizar la locación". La ley ya no trae una regla por defecto: si el
contrato no dice cómo se devuelve, el inquilino depende de la buena voluntad del propietario.

## Para quién

Un inquilino y un propietario que pactan el depósito en dólares y quieren que las reglas de
devolución estén escritas y se cumplan solas.

## Qué hace (y qué no)

- El propietario crea la garantía: inquilino, mediador, monto en USDC, fin del contrato y plazos.
- El inquilino aprueba al contrato (`approve`) y deposita: el contrato cobra con `transfer_from`.
- La plata queda en el contrato. Nadie la puede sacar fuera de estas reglas:
  - El propietario puede liberarla antes: vuelve todo al inquilino.
  - Al terminar, el propietario tiene un plazo para reclamar un monto con la huella de su prueba.
  - Si no reclama a tiempo, cualquiera ejecuta la devolución del 100 % al inquilino.
  - Si reclama, el inquilino acepta (se reparte) o disputa.
  - Si nadie responde, el reclamo queda firme. En disputa decide el mediador, entre 0 y lo
    reclamado. Si el mediador no decide a tiempo, todo vuelve al inquilino.
- No hace: ajustes por inflación, intereses, cobro de alquileres, datos personales en la cadena.

## Mecánicas de la consigna

1. Cobrar con `approve` + `transfer_from` (depósito).
2. Guardar fondos en el contrato y pagarlos según reglas.
3. Repartir o devolver según una condición (plazos, reclamo, laudo).

## Entregables

- Contrato Soroban en Testnet con USDC de Circle.
- Tests, incluido uno donde alguien sin permiso intenta mover fondos y falla.
- Frontend con wallet y una página de transparencia: saldo del contrato y movimientos con link
  a Stellar Expert.
- README: problema, para quién y por qué el dinero se mueve así.
- 15 commits o más.

## Terminado cuando

`cargo test` pasa, el wasm compila, el contrato está en Testnet con un caso real recorrido, la
web muestra saldo y movimientos, y el README está completo.
