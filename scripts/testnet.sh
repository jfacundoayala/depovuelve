#!/usr/bin/env bash
# Despliega el contrato en Stellar Testnet y recorre dos casos reales con USDC.
#
# Uso, desde la raíz del repo, con el CLI de Stellar instalado:
#   bash scripts/testnet.sh cuentas     crea y fondea las cuentas de prueba, y les da USDC
#   bash scripts/testnet.sh desplegar   sube el wasm y crea el contrato (escribe frontend/src/contrato.json)
#   bash scripts/testnet.sh casos       recorre los casos y anota cada transacción en docs/testnet.md
#
# Las claves quedan en la configuración del CLI (fuera del repo). Son cuentas de
# Testnet sin valor real.
set -euo pipefail

RED=testnet
USDC_EMISOR=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
WASM=wasm/garantia_usdc.wasm
# Plazo mínimo de este despliegue: 60 s, para poder mostrar un caso en minutos.
MIN_PLAZO=60
CUENTAS=(gu-desplegador gu-propietario gu-inquilino gu-mediador)
EVIDENCIA=docs/testnet.md

dir() { stellar keys address "$1"; }
usdc_id() { stellar contract id asset --asset "USDC:${USDC_EMISOR}" --network "$RED"; }
contrato() { node -p "require('./frontend/src/contrato.json').contractId"; }

# Ejecuta una llamada al contrato y anota la transacción.
invocar() {
  local fuente="$1" texto="$2"
  shift 2
  local salida
  salida=$(stellar contract invoke --id "$(contrato)" --source "$fuente" --network "$RED" -- "$@" 2>&1)
  echo "$salida" | tail -1
  local hash
  hash=$(echo "$salida" | grep -oE '[0-9a-f]{64}' | head -1 || true)
  echo "| ${texto} | \`$*\` | [${hash:0:10}…](https://stellar.expert/explorer/testnet/tx/${hash}) |" >>"$EVIDENCIA"
}

esperar() {
  echo "Esperando $1 s…"
  sleep "$1"
}

cuentas() {
  for c in "${CUENTAS[@]}"; do
    stellar keys address "$c" >/dev/null 2>&1 || stellar keys generate "$c" --network "$RED" --fund
  done
  for c in gu-propietario gu-inquilino; do
    stellar tx new change-trust --source "$c" --line "USDC:${USDC_EMISOR}" --network "$RED" >/dev/null || true
  done
  # El inquilino cambia XLM por 2.500 USDC en el DEX de Testnet (unos 1.100 XLM).
  stellar tx new path-payment-strict-receive --source gu-inquilino --network "$RED" \
    --send-asset native --send-max 50000000000 \
    --destination "$(dir gu-inquilino)" --dest-asset "USDC:${USDC_EMISOR}" --dest-amount 25000000000
  echo "Cuentas listas:"
  for c in "${CUENTAS[@]}"; do echo "  $c $(dir "$c")"; done
}

desplegar() {
  [ -f "$WASM" ] || { echo "Falta $WASM: corré bash scripts/contratos.sh build"; exit 1; }
  local id
  id=$(stellar contract deploy --wasm "$WASM" --source gu-desplegador --network "$RED" \
    -- --token "$(usdc_id)" --min_plazo "$MIN_PLAZO")
  printf '{ "contractId": "%s", "lector": "%s" }\n' "$id" "$(dir gu-desplegador)" >frontend/src/contrato.json
  echo "Contrato: $id"
}

hash_de() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }

terminos() {
  local fin=$(($(date +%s) + $1))
  cat <<EOF
{"inquilino":"$(dir gu-inquilino)","mediador":"$(dir gu-mediador)","monto":"$2","fin":$fin,"plazos":{"reclamo":$3,"respuesta":$3,"mediador":$3},"hash_contrato":"$(hash_de "contrato de alquiler $4")"}
EOF
}

aprobar_y_depositar() {
  local id="$1" t="$2" monto="$3"
  local ledger
  ledger=$(stellar ledger latest --network "$RED" --output json | node -p "JSON.parse(require('fs').readFileSync(0)).sequence")
  local salida hash
  salida=$(stellar contract invoke --id "$(usdc_id)" --source gu-inquilino --network "$RED" -- approve \
    --from "$(dir gu-inquilino)" --spender "$(contrato)" --amount "$monto" --expiration_ledger $((ledger + 17280)) 2>&1)
  hash=$(echo "$salida" | grep -oE '[0-9a-f]{64}' | head -1 || true)
  echo "| Inquilino aprueba al contrato | \`approve ${monto}\` en USDC | [${hash:0:10}…](https://stellar.expert/explorer/testnet/tx/${hash}) |" >>"$EVIDENCIA"
  invocar gu-inquilino "Inquilino deposita (transfer_from)" depositar --id "$id" --terminos "$t"
}

casos() {
  local t id1 id2
  {
    echo "# Casos en Testnet"
    echo
    echo "Contrato: [\`$(contrato)\`](https://stellar.expert/explorer/testnet/contract/$(contrato))"
    echo
    echo "| Paso | Llamada | Transacción |"
    echo "| :-- | :-- | :-- |"
  } >"$EVIDENCIA"

  # Caso 1: reclamo parcial con prueba, disputa y decisión del mediador.
  t=$(terminos 90 12000000000 60 uno)
  id1=$(invocar gu-propietario "Caso 1: el propietario crea la garantía (1.200 USDC)" crear \
    --propietario "$(dir gu-propietario)" --terminos "$t" | tr -d '"')
  aprobar_y_depositar "$id1" "$t" 12000000000

  # Caso 2: nadie reclama y un tercero devuelve el 100 %.
  t=$(terminos 90 8000000000 60 dos)
  id2=$(invocar gu-propietario "Caso 2: el propietario crea la garantía (800 USDC)" crear \
    --propietario "$(dir gu-propietario)" --terminos "$t" | tr -d '"')
  aprobar_y_depositar "$id2" "$t" 8000000000

  esperar 100
  invocar gu-propietario "Caso 1: reclamo de 300 USDC con la huella de la prueba (900 vuelven al instante)"     reclamar --id "$id1" --monto 3000000000 --hash_prueba "$(hash_de 'fotos del bano')"
  invocar gu-inquilino "Caso 1: el inquilino disputa" disputar --id "$id1"
  invocar gu-mediador "Caso 1: el mediador decide 120 USDC para el propietario" laudar --id "$id1" --al_propietario 1200000000

  # Un intruso (el mediador) intenta liberar la garantía 2 en nombre del propietario: falla.
  if stellar contract invoke --id "$(contrato)" --source gu-mediador --network "$RED" -- liberar --id "$id2" >/dev/null 2>&1; then
    echo "ERROR: el intento sin permiso no falló" >&2
    exit 1
  fi
  echo "| Caso 2: el mediador intenta liberar la garantía en nombre del propietario | \`liberar --id ${id2}\` | Rechazado: falta la firma del propietario |" >>"$EVIDENCIA"

  esperar 60
  invocar gu-mediador "Caso 2: un tercero devuelve el 100 % porque nadie reclamó" devolver_sin_reclamo --id "$id2"
  echo "Listo. Evidencia en $EVIDENCIA"
}

"${1:?uso: testnet.sh cuentas|desplegar|casos}"
