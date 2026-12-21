#!/usr/bin/env bash
# Vault con rendimiento real: despliega en Testnet el vault que presta en Blend y
# un inversor (el mismo contrato de siempre) que trabaja con él.
#
# Uso, desde la raíz del repo, con el CLI de Stellar instalado:
#   bash scripts/blend.sh desplegar            crea los dos contratos (escribe frontend/src/blend.json)
#   bash scripts/blend.sh desplegar-release v2.0.0
#                                              igual, con los wasm del release verificable
#   bash scripts/blend.sh invertir 10          la cuenta de prueba invierte 10 USDC
#   bash scripts/blend.sh ver                  muestra el vault y la posición
#   bash scripts/blend.sh retirar [shares]     la cuenta de prueba retira esas shares, o todo
#
# Antes: bash scripts/contratos.sh build y bash scripts/vault.sh cuentas.
# Blend usa en Testnet su propio USDC de prueba, distinto del de Circle.
set -euo pipefail

RED=testnet
# Direcciones publicadas por Blend: blend-capital/blend-utils, testnet.contracts.json.
POOL=CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF
EMISOR=GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56
CUENTA=gu-inquilino
IDS=frontend/src/blend.json
WASM_VAULT=wasm/depovuelve_vault_blend.wasm
WASM_INVERSOR=wasm/depovuelve_inversor.wasm

dir() { stellar keys address "$1"; }
id_de() { node -p "JSON.parse(require('fs').readFileSync('$IDS')).$1"; }
llamar() { stellar contract invoke --id "$1" --source "$2" --network "$RED" -- "${@:3}"; }

desplegar() {
  local token vault inversor
  token=$(stellar contract id asset --asset "USDC:${EMISOR}" --network "$RED")
  vault=$(stellar contract deploy --wasm "$WASM_VAULT" --source gu-desplegador --network "$RED" \
    -- --pool "$POOL" --token "$token" | tail -1)
  inversor=$(stellar contract deploy --wasm "$WASM_INVERSOR" --source gu-desplegador --network "$RED" \
    -- --vault "$vault" | tail -1)
  printf '{ "vault": "%s", "inversor": "%s", "pool": "%s", "emisor": "%s" }\n' "$vault" "$inversor" "$POOL" "$EMISOR" >"$IDS"
  cat "$IDS"
}

desplegar_release() {
  local etiqueta="${1:?uso: blend.sh desplegar-release <etiqueta>}" carpeta p rel
  carpeta=$(mktemp -d)
  for p in depovuelve-vault-blend depovuelve-inversor; do
    rel=$(gh release list --limit 100 --json tagName --jq ".[].tagName | select(startswith(\"${etiqueta}_${p}_\"))" | head -1)
    [ -n "$rel" ] || { echo "No hay release de $p para $etiqueta"; exit 1; }
    gh release download "$rel" --pattern "*.wasm" --output "$carpeta/$p.wasm"
  done
  WASM_VAULT="$carpeta/depovuelve-vault-blend.wasm"
  WASM_INVERSOR="$carpeta/depovuelve-inversor.wasm"
  sha256sum "$WASM_VAULT" "$WASM_INVERSOR"
  desplegar
}

invertir() {
  local monto="${1:?uso: blend.sh invertir <USDC>}"
  stellar tx new change-trust --source "$CUENTA" --line "USDC:${EMISOR}" --network "$RED" >/dev/null
  # Cambia XLM por el USDC de Blend en el DEX de Testnet.
  stellar tx new path-payment-strict-receive --source "$CUENTA" --network "$RED" \
    --send-asset native --send-max 30000000000 --destination "$(dir "$CUENTA")" \
    --dest-asset "USDC:${EMISOR}" --dest-amount $((monto * 10000000)) \
    --path "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" >/dev/null
  llamar "$(id_de inversor)" "$CUENTA" invertir --de "$(dir "$CUENTA")" --monto $((monto * 10000000))
}

ver() {
  echo "Vault:    $(llamar "$(id_de vault)" "$CUENTA" estado 2>/dev/null)"
  echo "Posición: $(llamar "$(id_de inversor)" "$CUENTA" posicion --de "$(dir "$CUENTA")" 2>/dev/null)"
}

retirar() {
  local shares="${1:-}"
  [ -n "$shares" ] || shares=$(llamar "$(id_de inversor)" "$CUENTA" posicion --de "$(dir "$CUENTA")" 2>/dev/null |
    node -p 'JSON.parse(require("fs").readFileSync(0)).shares')
  llamar "$(id_de inversor)" "$CUENTA" retirar --a "$(dir "$CUENTA")" --shares "$shares"
}

case "${1:-}" in
  desplegar-release) desplegar_release "${2:-}" ;;
  desplegar | invertir | ver | retirar) "$@" ;;
  *) echo "uso: blend.sh desplegar|desplegar-release <etiqueta>|invertir <USDC>|ver|retirar" >&2; exit 2 ;;
esac
