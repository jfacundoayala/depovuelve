#!/usr/bin/env bash
# Despliega el contrato en Stellar Testnet y recorre cuatro casos reales con USDC.
#
# Uso, desde la raíz del repo, con el CLI de Stellar instalado:
#   bash scripts/testnet.sh cuentas     crea y fondea las cuentas de prueba, y les da USDC
#   bash scripts/testnet.sh desplegar   sube los wasm y crea el contrato (escribe frontend/src/contrato.json)
#   bash scripts/testnet.sh desplegar-release v1.0.0
#                                       igual, con los wasm del release verificable de esa etiqueta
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
WASM_PUENTE=wasm/depovuelve_puente.wasm
# Semilla del puente: 2 USDC, que alcanzan para 1 share. Se quedan en el vault.
SEMILLA=20000000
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
vault() { node -p "require('./frontend/src/vault.json').vault"; }
hash_de() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
anotar() { echo "| $1 | \`$2\` | $3 |" >>"$EVIDENCIA"; }
enlace() { echo "[${1:0:10}…](${EXPERT}/tx/$1)"; }

# Ejecuta una llamada a un contrato, anota la transacción y devuelve el resultado.
llamar() {
  local id="$1" fuente="$2" texto="$3"
  shift 3
  local salida hash intento=1
  until salida=$(stellar contract invoke --id "$id" --source "$fuente" --network "$RED" -- "$@" 2>&1); do
    # Con la cola del nodo llena la llamada ni se simuló: no se envió nada y se puede repetir.
    if [ "$intento" -lt 5 ] && grep -q "preflight queue full" <<<"$salida"; then
      intento=$((intento + 1))
      sleep 5
      continue
    fi
    echo "FALLÓ: $texto" >&2
    echo "$salida" | tail -5 >&2
    exit 1
  done
  hash=$(echo "$salida" | grep -oE '[0-9a-f]{64}' | head -1 || true)
  anotar "$texto" "$1" "$(enlace "$hash")"
  echo "$salida" | tail -1
}
invocar() {
  local fuente="$1"
  shift
  llamar "$(contrato)" "$fuente" "$@"
}

# Un intento sin permiso: tiene que fallar, y porque lo rechazó el contrato o
# faltó una firma (el CLI ni la manda). Si no falla, o falla por otra cosa (la red, un argumento mal
# escrito), el script se corta: eso no es un rechazo.
intruso() {
  local id="$1" fuente="$2" texto="$3" salida
  shift 3
  if salida=$(stellar contract invoke --id "$id" --source "$fuente" --network "$RED" -- "$@" 2>&1); then
    echo "ERROR: el intento sin permiso no falló: $texto" >&2
    exit 1
  fi
  if ! grep -qE 'Error\((Contract|Auth)|Missing signing key' <<<"$salida"; then
    echo "ERROR: falló por otro motivo: $texto" >&2
    tail -5 <<<"$salida" >&2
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
  [ -f "$WASM" ] && [ -f "$WASM_RECIBO" ] && [ -f "$WASM_PUENTE" ] || { echo "Faltan los wasm: corré bash scripts/contratos.sh build"; exit 1; }
  local recibo id puente
  recibo=$(stellar contract upload --wasm "$WASM_RECIBO" --source gu-desplegador --network "$RED" | tail -1)
  echo "Wasm del recibo: $recibo"
  # El puente invierte los depósitos en el vault de frontend/src/vault.json.
  # PUENTE=C… reusa uno ya desplegado.
  puente="${PUENTE:-}"
  [ -n "$puente" ] || puente=$(stellar contract deploy --wasm "$WASM_PUENTE" --source gu-desplegador --network "$RED" \
    -- --vault "$(vault)" --padrino "$(dir gu-desplegador)" --semilla "$SEMILLA" | tail -1)
  echo "Puente: $puente"
  id=$(stellar contract deploy --wasm "$WASM" --source gu-desplegador --network "$RED" \
    -- --token "$(usdc_id)" --tesoreria "$(dir gu-tesoreria)" --tarifa "$TARIFA" \
    --min_plazo "$MIN_PLAZO" --recibo_wasm "$recibo" --boveda "\"$puente\"" | tail -1)
  printf '{ "contractId": "%s", "lector": "%s", "puente": "%s" }\n' "$id" "$(dir gu-desplegador)" "$puente" >frontend/src/contrato.json
  echo "Contrato: $id"
}

# Despliega los wasm del release verificable (SEP-55) de la etiqueta dada, así
# stellar.expert muestra el contrato como verificado.
desplegar_release() {
  local etiqueta="${1:?uso: testnet.sh desplegar-release vX.Y.Z}" dir
  dir=$(mktemp -d)
  # El workflow oficial nombra cada release <etiqueta>_<paquete>[_pkg<versión>]_cli<versión>.
  local p rel
  for p in garantia-usdc garantia-recibo depovuelve-puente; do
    rel=$(gh release list --limit 100 --json tagName --jq ".[].tagName | select(startswith(\"${etiqueta}_${p}_\"))" | head -1)
    [ -n "$rel" ] || { echo "No hay release de $p para $etiqueta"; exit 1; }
    gh release download "$rel" --pattern "*.wasm" --dir "$dir"
  done
  WASM=$(ls "$dir"/garantia-usdc*.wasm)
  WASM_RECIBO=$(ls "$dir"/garantia-recibo*.wasm)
  WASM_PUENTE=$(ls "$dir"/depovuelve-puente*.wasm)
  sha256sum "$WASM" "$WASM_RECIBO" "$WASM_PUENTE"
  desplegar
}

# Un reclamo en JSON a partir de ternas: concepto monto texto-de-la-prueba.
rubros() {
  local sep="" json="["
  while [ $# -gt 0 ]; do
    json+="${sep}{\"concepto\":\"$1\",\"monto\":\"$2\",\"prueba\":\"$(hash_de "$3")\"}"
    sep=","
    shift 3
  done
  echo "${json}]"
}

# El cuarto dato dice si el depósito se invierte (por defecto, sí).
terminos() {
  cat <<JSON
{"propietario":"$(dir gu-propietario)","inquilino":"$(dir gu-inquilino)","invertir":${4:-true},"mediador":"$(dir gu-mediador)","arbitro":"$(dir gu-arbitro)","monto":"$2","fin":$1,"plazos":{"reclamo":$PLAZO,"respuesta":$PLAZO,"mediacion":$PLAZO,"arbitraje":$PLAZO},"hash_contrato":"$(hash_de "contrato de alquiler $3")","acta_entrada":"$(hash_de "acta de entrada $3")"}
JSON
}

# Crea una garantía y el inquilino la deposita. Devuelve el id.
abrir() {
  local fin="$1" monto="$2" nombre="$3" invertir="${4:-true}" t id
  t=$(terminos "$fin" "$monto" "$nombre" "$invertir")
  id=$(invocar gu-inmobiliaria "${nombre}: la inmobiliaria crea la garantía y paga la tarifa" \
    crear --administra "$(dir gu-inmobiliaria)" --terminos "$t" | tr -d '"')
  aprobar gu-inquilino "$monto" "${nombre}: el inquilino aprueba al contrato por el monto"
  invocar gu-inquilino "${nombre}: el inquilino deposita (transfer_from) y recibe rDEPO" \
    depositar --id "$id" --terminos "$t" >/dev/null
  echo "$id"
}

abierta() {
  comprar_usdc gu-inmobiliaria "$TARIFA"
  aprobar gu-inmobiliaria "$TARIFA" "La inmobiliaria aprueba al contrato por una tarifa más"
  abrir "$(($(date +%s) + 31536000))" 5000000000 "Garantía abierta (500 USDC, un año)" >/dev/null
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
  fin=$(($(date +%s) + 420))
  aprobar gu-inmobiliaria $((4 * TARIFA)) "La inmobiliaria aprueba al contrato por cuatro tarifas"
  c1=$(abrir "$fin" 12000000000 "Caso 1 (1.200 USDC)")
  c2=$(abrir "$fin" 6000000000 "Caso 2 (600 USDC)")
  # En el caso 3 las partes eligieron no invertir: el depósito queda en el contrato.
  c3=$(abrir "$fin" 4000000000 "Caso 3 (400 USDC, sin invertir)" false)
  # El caso 4 estaba pactado para más tarde: las dos partes firman salir antes.
  c4=$(abrir "$((fin + 86400))" 3000000000 "Caso 4 (300 USDC)")

  invocar gu-inquilino "Caso 4: el inquilino propone una fecha" \
    proponer_fin --id "$c4" --por "$(dir gu-inquilino)" --fin "$((fin + 43200))" >/dev/null
  invocar gu-inmobiliaria "Caso 4: la inmobiliaria la rechaza" \
    cancelar_fin --id "$c4" --por "$(dir gu-inmobiliaria)" >/dev/null
  invocar gu-inquilino "Caso 4: el inquilino propone salir antes" \
    proponer_fin --id "$c4" --por "$(dir gu-inquilino)" --fin "$fin" >/dev/null
  invocar gu-inmobiliaria "Caso 4: la inmobiliaria firma la misma fecha" \
    aceptar_fin --id "$c4" --por "$(dir gu-inmobiliaria)" --fin "$fin" >/dev/null
  llamar "$(vault)" gu-desplegador "El vault rinde 1 %: los depósitos guardados valen más" \
    accrue --porcentaje 1 >/dev/null

  recibo=$(stellar contract invoke --id "$(contrato)" --source gu-desplegador --network "$RED" --send no -- config |
    node -p "JSON.parse(require('fs').readFileSync(0)).recibo")
  intruso "$recibo" gu-inquilino "el inquilino intenta transferir su recibo" \
    transfer --from "$(dir gu-inquilino)" --to "$(dir gu-mediador)" --amount 1
  intruso "$(contrato)" gu-mediador "el conciliador intenta liberar el caso 4 en nombre de la inmobiliaria" \
    liberar --id "$c4"

  esperar_hasta $((fin + 5))

  # Caso 1: reclamo por rubros, disputa y acta de acuerdo en la conciliación.
  invocar gu-inmobiliaria "Caso 1: reclamo de 300 en tres rubros, renta 200, agua 40 y daños 60 (900 vuelven al instante)" \
    reclamar --id "$c1" --rubros "$(rubros RentaImpaga 2000000000 'recibo de renta de noviembre' \
      Servicios 400000000 'recibo de AyA' Danos 600000000 'fotos del bano contra el acta de entrada')" >/dev/null
  invocar gu-inquilino "Caso 1: el inquilino disputa y empieza la conciliación" disputar --id "$c1" >/dev/null
  invocar gu-mediador "Caso 1: el conciliador registra el acta: 150 al propietario" \
    registrar_acta --id "$c1" --al_propietario 1500000000 --hash_acta "$(hash_de 'acta de acuerdo 1')" >/dev/null

  # Caso 2: sin acuerdo en la mediación, decide el árbitro.
  invocar gu-inmobiliaria "Caso 2: reclamo de 400 en dos rubros, daños 300 y limpieza 100" \
    reclamar --id "$c2" --rubros "$(rubros Danos 3000000000 'facturas de pintura' Limpieza 1000000000 'fotos de la cocina')" >/dev/null
  invocar gu-inquilino "Caso 2: el inquilino disputa" disputar --id "$c2" >/dev/null
  invocar gu-mediador "Caso 2: el conciliador certifica que no hubo acuerdo: pasa al árbitro" \
    sin_acuerdo --id "$c2" --hash_acta "$(hash_de 'acta sin acuerdo 2')" >/dev/null
  intruso "$(contrato)" gu-propietario "el propietario intenta laudar en su favor" \
    laudar --id "$c2" --al_propietario 4000000000 --hash_laudo "$(hash_de 'laudo falso')"
  invocar gu-arbitro "Caso 2: el árbitro lauda 100 para el propietario" \
    laudar --id "$c2" --al_propietario 1000000000 --hash_laudo "$(hash_de 'laudo 2')" >/dev/null

  # Caso 3: acuerdo directo entre las partes, sin conciliador.
  invocar gu-inmobiliaria "Caso 3: reclamo de 200 por daños con prueba" \
    reclamar --id "$c3" --rubros "$(rubros Danos 2000000000 'presupuesto de plomero')" >/dev/null
  invocar gu-inquilino "Caso 3: el inquilino propone un acuerdo: 80 al propietario" \
    proponer_acuerdo --id "$c3" --por "$(dir gu-inquilino)" --al_propietario 800000000 \
    --hash "$(hash_de 'acuerdo firmado 3')" >/dev/null
  invocar gu-inmobiliaria "Caso 3: la inmobiliaria acepta el mismo acuerdo" \
    aceptar_acuerdo --id "$c3" --por "$(dir gu-inmobiliaria)" --al_propietario 800000000 \
    --hash "$(hash_de 'acuerdo firmado 3')" >/dev/null

  # Caso 4: nadie reclama y un tercero devuelve el 100 %.
  esperar_hasta $((fin + PLAZO + 5))
  invocar gu-mediador "Caso 4: un tercero que no es parte devuelve el 100 % porque nadie reclamó" \
    devolver_sin_reclamo --id "$c4" >/dev/null

  # Una garantía de un año queda abierta: así la web muestra plata guardada.
  abierta

  {
    echo
    echo "## Historial que dejaron los cuatro cierres"
    echo
    for c in gu-inquilino gu-inmobiliaria gu-propietario; do
      echo "- \`$c\`: \`$(stellar contract invoke --id "$(contrato)" --source gu-desplegador --network "$RED" --send no -- historial --cuenta "$(dir "$c")")\`"
    done
  } >>"$EVIDENCIA"
  echo "Listo. Evidencia en $EVIDENCIA"
}

case "${1:?uso: testnet.sh cuentas|desplegar|desplegar-release vX.Y.Z|casos}" in
  desplegar-release) desplegar_release "${2:-}" ;;
  *) "$1" ;;
esac
