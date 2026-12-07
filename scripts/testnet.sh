#!/usr/bin/env bash
# Despliega el contrato en Stellar Testnet y recorre cuatro casos reales con USDC.
#
# Uso, desde la raíz del repo, con el CLI de Stellar instalado:
#   bash scripts/testnet.sh cuentas     crea y fondea las cuentas de prueba, y les da USDC
#   bash scripts/testnet.sh desplegar   sube los wasm y crea el contrato (escribe frontend/src/contrato.json)
#   bash scripts/testnet.sh casos       recorre los casos y anota cada transacción en docs/testnet.md
#
# Antes: bash scripts/contratos.sh build (deja los wasm en wasm/).
# Las claves quedan en la configuración del CLI (fuera del repo). Son cuentas de
# Testnet sin valor real.
set -euo pipefail

RED=testnet
USDC_EMISOR=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
WASM=wasm/garantia_usdc.wasm
WASM_RECIBO=wasm/garantia_recibo.wasm
# Plazo mínimo de este despliegue: 60 s, para poder mostrar los casos en minutos.
MIN_PLAZO=60
# Tarifa por garantía: 30 USDC (7 decimales).
TARIFA=300000000
# Plazos de los casos: 5 minutos cada uno.
PLAZO=300
CUENTAS=(gu-desplegador gu-tesoreria gu-inmobiliaria gu-propietario gu-inquilino gu-mediador gu-arbitro)
EVIDENCIA=docs/testnet.md
EXPERT=https://stellar.expert/explorer/testnet

dir() { stellar keys address "$1"; }
usdc_id() { stellar contract id asset --asset "USDC:${USDC_EMISOR}" --network "$RED"; }
contrato() { node -p "require('./frontend/src/contrato.json').contractId"; }
hash_de() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
anotar() { echo "| $1 | \`$2\` | $3 |" >>"$EVIDENCIA"; }
enlace() { echo "[${1:0:10}…](${EXPERT}/tx/$1)"; }

# Ejecuta una llamada a un contrato, anota la transacción y devuelve el resultado.
llamar() {
  local id="$1" fuente="$2" texto="$3"
  shift 3
  local salida hash
  if ! salida=$(stellar contract invoke --id "$id" --source "$fuente" --network "$RED" -- "$@" 2>&1); then
    echo "FALLÓ: $texto" >&2
    echo "$salida" | tail -5 >&2
    exit 1
  fi
  hash=$(echo "$salida" | grep -oE '[0-9a-f]{64}' | head -1 || true)
  anotar "$texto" "$1" "$(enlace "$hash")"
  echo "$salida" | tail -1
}
invocar() {
  local fuente="$1"
  shift
  llamar "$(contrato)" "$fuente" "$@"
}

# Un intento sin permiso: tiene que fallar. Si no falla, el script se corta.
intruso() {
  local id="$1" fuente="$2" texto="$3"
  shift 3
  if stellar contract invoke --id "$id" --source "$fuente" --network "$RED" -- "$@" >/dev/null 2>&1; then
    echo "ERROR: el intento sin permiso no falló: $texto" >&2
    exit 1
  fi
  anotar "**Intruso:** $texto" "$1" "Rechazado"
}

aprobar() {
  local fuente="$1" monto="$2" texto="$3" ledger
  ledger=$(stellar ledger latest --network "$RED" --output json | node -p "JSON.parse(require('fs').readFileSync(0)).sequence")
  llamar "$(usdc_id)" "$fuente" "$texto" approve --from "$(dir "$fuente")" --spender "$(contrato)" \
    --amount "$monto" --live_until_ledger $((ledger + 17280)) >/dev/null
}

esperar_hasta() {
  local falta=$(($1 - $(date +%s)))
  if [ "$falta" -gt 0 ]; then
    echo "Esperando ${falta} s…"
    sleep "$falta"
  fi
}

comprar_usdc() {
  stellar tx new path-payment-strict-receive --source "$1" --network "$RED" \
    --send-asset native --send-max 50000000000 \
    --destination "$(dir "$1")" --dest-asset "USDC:${USDC_EMISOR}" --dest-amount "$2" >/dev/null
}

cuentas() {
  for c in "${CUENTAS[@]}"; do
    stellar keys address "$c" >/dev/null 2>&1 || stellar keys generate "$c" --network "$RED" --fund
  done
  for c in gu-tesoreria gu-inmobiliaria gu-propietario gu-inquilino; do
    stellar tx new change-trust --source "$c" --line "USDC:${USDC_EMISOR}" --network "$RED" >/dev/null || true
  done
  # Cambian XLM por USDC en el DEX de Testnet: 2.500 el inquilino, 120 la inmobiliaria.
  comprar_usdc gu-inquilino 25000000000
  comprar_usdc gu-inmobiliaria 1200000000
  echo "Cuentas listas:"
  for c in "${CUENTAS[@]}"; do echo "  $c $(dir "$c")"; done
}

desplegar() {
  [ -f "$WASM" ] && [ -f "$WASM_RECIBO" ] || { echo "Faltan los wasm: corré bash scripts/contratos.sh build"; exit 1; }
  local recibo id
  recibo=$(stellar contract upload --wasm "$WASM_RECIBO" --source gu-desplegador --network "$RED" | tail -1)
  echo "Wasm del recibo: $recibo"
  # Sin bóveda: en Testnet el USDC de Circle no tiene un mercado de préstamo.
  id=$(stellar contract deploy --wasm "$WASM" --source gu-desplegador --network "$RED" \
    -- --token "$(usdc_id)" --tesoreria "$(dir gu-tesoreria)" --tarifa "$TARIFA" \
    --min_plazo "$MIN_PLAZO" --recibo_wasm "$recibo" | tail -1)
  printf '{ "contractId": "%s", "lector": "%s" }\n' "$id" "$(dir gu-desplegador)" >frontend/src/contrato.json
  echo "Contrato: $id"
}

terminos() {
  cat <<JSON
{"propietario":"$(dir gu-propietario)","inquilino":"$(dir gu-inquilino)","mediador":"$(dir gu-mediador)","arbitro":"$(dir gu-arbitro)","monto":"$2","fin":$1,"plazos":{"reclamo":$PLAZO,"respuesta":$PLAZO,"mediacion":$PLAZO,"arbitraje":$PLAZO},"hash_contrato":"$(hash_de "contrato de alquiler $3")"}
JSON
}

# Crea una garantía y el inquilino la deposita. Devuelve el id.
abrir() {
  local fin="$1" monto="$2" nombre="$3" t id
  t=$(terminos "$fin" "$monto" "$nombre")
  id=$(invocar gu-inmobiliaria "${nombre}: la inmobiliaria crea la garantía y paga la tarifa" \
    crear --administra "$(dir gu-inmobiliaria)" --terminos "$t" | tr -d '"')
  aprobar gu-inquilino "$monto" "${nombre}: el inquilino aprueba al contrato por el monto"
  invocar gu-inquilino "${nombre}: el inquilino deposita (transfer_from) y recibe rDEPO" \
    depositar --id "$id" --terminos "$t" >/dev/null
  echo "$id"
}

casos() {
  local fin c1 c2 c3 c4 recibo
  {
    echo "# Casos en Testnet"
    echo
    echo "Contrato: [\`$(contrato)\`](${EXPERT}/contract/$(contrato))"
    echo
    echo "| Paso | Llamada | Transacción |"
    echo "| :-- | :-- | :-- |"
  } >"$EVIDENCIA"

  # Todas terminan a la vez, con margen para crear y depositar las cuatro.
  fin=$(($(date +%s) + 300))
  aprobar gu-inmobiliaria $((4 * TARIFA)) "La inmobiliaria aprueba al contrato por cuatro tarifas"
  c1=$(abrir "$fin" 12000000000 "Caso 1 (1.200 USDC)")
  c2=$(abrir "$fin" 6000000000 "Caso 2 (600 USDC)")
  c3=$(abrir "$fin" 4000000000 "Caso 3 (400 USDC)")
  c4=$(abrir "$fin" 3000000000 "Caso 4 (300 USDC)")

  recibo=$(stellar contract invoke --id "$(contrato)" --source gu-desplegador --network "$RED" --send no -- config |
    node -p "JSON.parse(require('fs').readFileSync(0)).recibo")
  intruso "$recibo" gu-inquilino "el inquilino intenta transferir su recibo" \
    transfer --from "$(dir gu-inquilino)" --to "$(dir gu-mediador)" --amount 1
  intruso "$(contrato)" gu-mediador "el mediador intenta liberar el caso 4 en nombre de la inmobiliaria" \
    liberar --id "$c4"

  esperar_hasta $((fin + 5))

  # Caso 1: reclamo, disputa y acta de acuerdo en la mediación.
  invocar gu-inmobiliaria "Caso 1: reclamo de 300 con la huella de la prueba (900 vuelven al instante)" \
    reclamar --id "$c1" --monto 3000000000 --hash_prueba "$(hash_de 'fotos del bano')" >/dev/null
  invocar gu-inquilino "Caso 1: el inquilino disputa y empieza la mediación" disputar --id "$c1" >/dev/null
  invocar gu-mediador "Caso 1: el mediador registra el acta: 150 al propietario" \
    registrar_acta --id "$c1" --al_propietario 1500000000 --hash_acta "$(hash_de 'acta de acuerdo 1')" >/dev/null

  # Caso 2: sin acuerdo en la mediación, decide el árbitro.
  invocar gu-inmobiliaria "Caso 2: reclamo de 400 con prueba" \
    reclamar --id "$c2" --monto 4000000000 --hash_prueba "$(hash_de 'facturas de pintura')" >/dev/null
  invocar gu-inquilino "Caso 2: el inquilino disputa" disputar --id "$c2" >/dev/null
  invocar gu-mediador "Caso 2: el mediador certifica que no hubo acuerdo: pasa al árbitro" \
    sin_acuerdo --id "$c2" --hash_acta "$(hash_de 'acta sin acuerdo 2')" >/dev/null
  intruso "$(contrato)" gu-propietario "el propietario intenta laudar en su favor" \
    laudar --id "$c2" --al_propietario 4000000000 --hash_laudo "$(hash_de 'laudo falso')"
  invocar gu-arbitro "Caso 2: el árbitro lauda 100 para el propietario" \
    laudar --id "$c2" --al_propietario 1000000000 --hash_laudo "$(hash_de 'laudo 2')" >/dev/null

  # Caso 3: acuerdo directo entre las partes, sin mediador.
  invocar gu-inmobiliaria "Caso 3: reclamo de 200 con prueba" \
    reclamar --id "$c3" --monto 2000000000 --hash_prueba "$(hash_de 'presupuesto de plomero')" >/dev/null
  invocar gu-inquilino "Caso 3: el inquilino propone un acuerdo: 80 al propietario" \
    proponer_acuerdo --id "$c3" --por "$(dir gu-inquilino)" --al_propietario 800000000 \
    --hash "$(hash_de 'acuerdo firmado 3')" >/dev/null
  invocar gu-inmobiliaria "Caso 3: la inmobiliaria acepta el mismo acuerdo" \
    aceptar_acuerdo --id "$c3" --por "$(dir gu-inmobiliaria)" --al_propietario 800000000 \
    --hash "$(hash_de 'acuerdo firmado 3')" >/dev/null

  # Caso 4: nadie reclama y un tercero devuelve el 100 %.
  esperar_hasta $((fin + PLAZO + 5))
  invocar gu-mediador "Caso 4: un tercero devuelve el 100 % porque nadie reclamó" \
    devolver_sin_reclamo --id "$c4" >/dev/null
  echo "Listo. Evidencia en $EVIDENCIA"
}

"${1:?uso: testnet.sh cuentas|desplegar|casos}"
