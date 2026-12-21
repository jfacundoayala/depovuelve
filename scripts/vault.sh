#!/usr/bin/env bash
# Despliega el vault y el inversor en Testnet, y simula el rendimiento.
#
# Uso, desde la raíz del repo, con el CLI de Stellar instalado:
#   bash scripts/vault.sh cuentas      crea las cuentas de prueba y les da USDC
#   bash scripts/vault.sh desplegar    crea los dos contratos (escribe frontend/src/vault.json)
#   bash scripts/vault.sh desplegar-release v2.0.0
#                                      igual, con los wasm del release verificable
#   bash scripts/vault.sh accrue 5     el vault rinde 5 %; el admin pone el interés
#   bash scripts/vault.sh ver          muestra el vault y la posición de la cuenta de prueba
#   bash scripts/vault.sh retirar      la cuenta de prueba retira todo
#   bash scripts/vault.sh recorrido    invierte 100, corre accrue(5), muestra la posición y dos rechazos
#
# Antes: bash scripts/contratos.sh build (deja los wasm en wasm/).
# Variables opcionales: RED y TOKEN (para probar en otra red), e IDS (dónde se
# guardan las direcciones).
# Las claves quedan en la configuración del CLI, fuera del repo.
set -euo pipefail

RED="${RED:-testnet}"
USDC_EMISOR=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
CUENTA_ADMIN=gu-desplegador
CUENTA=gu-inquilino
IDS="${IDS:-frontend/src/vault.json}"
UNIDAD=10000000
WASM_VAULT=wasm/depovuelve_vault.wasm
WASM_INVERSOR=wasm/depovuelve_inversor.wasm

dir() { stellar keys address "$1"; }
token() { echo "${TOKEN:-$(stellar contract id asset --asset "USDC:${USDC_EMISOR}" --network "$RED")}"; }
id_de() { node -p "JSON.parse(require('fs').readFileSync('$IDS')).$1"; }
llamar() { # contrato cuenta función argumentos…
  local id="$1" fuente="$2"
  shift 2
  stellar contract invoke --id "$id" --source "$fuente" --network "$RED" -- "$@"
}

cuentas() {
  local c
  for c in "$CUENTA_ADMIN" "$CUENTA"; do
    stellar keys address "$c" >/dev/null 2>&1 || stellar keys generate "$c"
    # Si la cuenta ya existe en la red, Friendbot se queja y se sigue.
    stellar keys fund "$c" --network "$RED" >/dev/null 2>&1 || true
    [ -n "${TOKEN:-}" ] && continue
    stellar tx new change-trust --source "$c" --line "USDC:${USDC_EMISOR}" --network "$RED" >/dev/null
    # Cambia XLM por 200 USDC en el DEX de Testnet.
    stellar tx new path-payment-strict-receive --source "$c" --network "$RED" \
      --send-asset native --send-max 50000000000 \
      --destination "$(dir "$c")" --dest-asset "USDC:${USDC_EMISOR}" --dest-amount $((200 * UNIDAD)) >/dev/null
  done
  echo "Cuentas listas."
}

desplegar() {
  local vault inversor
  vault=$(stellar contract deploy --wasm "$WASM_VAULT" --source "$CUENTA_ADMIN" --network "$RED" \
    -- --admin "$(dir "$CUENTA_ADMIN")" --token "$(token)" | tail -1)
  inversor=$(stellar contract deploy --wasm "$WASM_INVERSOR" --source "$CUENTA_ADMIN" --network "$RED" \
    -- --vault "$vault" | tail -1)
  printf '{ "vault": "%s", "inversor": "%s" }\n' "$vault" "$inversor" >"$IDS"
  echo "Vault:    $vault"
  echo "Inversor: $inversor"
}

# Despliega los wasm del release verificable (SEP-55) de la etiqueta dada.
desplegar_release() {
  local etiqueta="${1:?uso: vault.sh desplegar-release <etiqueta>}" carpeta p rel
  carpeta=$(mktemp -d)
  for p in depovuelve-vault depovuelve-inversor; do
    rel=$(gh release list --limit 100 --json tagName --jq ".[].tagName | select(startswith(\"${etiqueta}_${p}_\"))" | head -1)
    [ -n "$rel" ] || { echo "No hay release de $p para $etiqueta"; exit 1; }
    gh release download "$rel" --pattern "*.wasm" --output "$carpeta/$p.wasm"
  done
  WASM_VAULT="$carpeta/depovuelve-vault.wasm"
  WASM_INVERSOR="$carpeta/depovuelve-inversor.wasm"
  sha256sum "$WASM_VAULT" "$WASM_INVERSOR"
  desplegar
}

# Una llamada que tiene que fallar, y por el motivo esperado: si falla por otra
# cosa (la red, un id vacío) el script se corta.
rechazo() { # motivo contrato cuenta función argumentos…
  local motivo="$1" salida
  shift
  # La cuenta que falta firmar se busca por su dirección.
  [ "$motivo" = "$CUENTA_ADMIN" ] && motivo="$(dir "$CUENTA_ADMIN")"
  if salida=$(llamar "$@" 2>&1); then
    echo "ERROR: el intento no falló" >&2
    exit 1
  fi
  if ! grep -qF -- "$motivo" <<<"$salida"; then
    echo "ERROR: falló por otro motivo:" >&2
    tail -5 <<<"$salida" >&2
    exit 1
  fi
  echo "Rechazado."
}

accrue() {
  llamar "$(id_de vault)" "$CUENTA_ADMIN" accrue --porcentaje "${1:?uso: vault.sh accrue <porcentaje>}"
}

ver() {
  echo "Precio por share: $(llamar "$(id_de vault)" "$CUENTA_ADMIN" precio_por_share 2>/dev/null)"
  echo "Vault:            $(llamar "$(id_de vault)" "$CUENTA_ADMIN" estado 2>/dev/null)"
  echo "Posición:         $(llamar "$(id_de inversor)" "$CUENTA" posicion --de "$(dir "$CUENTA")" 2>/dev/null)"
}

retirar() {
  local shares
  shares=$(llamar "$(id_de inversor)" "$CUENTA" posicion --de "$(dir "$CUENTA")" 2>/dev/null |
    node -p 'JSON.parse(require("fs").readFileSync(0)).shares')
  [ "$shares" = 0 ] && { echo "No hay nada para retirar."; return; }
  llamar "$(id_de inversor)" "$CUENTA" retirar --a "$(dir "$CUENTA")" --shares "$shares"
}

recorrido() {
  echo "== Invertir 100 =="
  llamar "$(id_de inversor)" "$CUENTA" invertir --de "$(dir "$CUENTA")" --monto $((100 * UNIDAD))
  ver
  echo "== accrue(5) =="
  accrue 5
  ver
  echo "== Alguien que no es el admin intenta correr accrue =="
  rechazo "$CUENTA_ADMIN" "$(id_de vault)" "$CUENTA" accrue --porcentaje 5
  echo "== Invertir 0: el inversor lo rechaza con su propio error =="
  rechazo "#101" "$(id_de inversor)" "$CUENTA" invertir --de "$(dir "$CUENTA")" --monto 0
}

case "${1:-}" in
  desplegar-release) desplegar_release "${2:-}" ;;
  cuentas | desplegar | accrue | ver | retirar | recorrido) "$@" ;;
  *) echo "uso: vault.sh cuentas|desplegar|desplegar-release <etiqueta>|accrue <porcentaje>|ver|retirar|recorrido" >&2; exit 2 ;;
esac
