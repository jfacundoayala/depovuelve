#!/usr/bin/env bash
# Compila, prueba y opera los contratos dentro de Docker.
# No hace falta instalar Rust ni el CLI de Stellar en la máquina.
#
# Uso, desde la raíz del repositorio:
#   bash scripts/contratos.sh test                 corre todas las pruebas
#   bash scripts/contratos.sh build                compila los .wasm en wasm/
#   bash scripts/contratos.sh stellar <args...>    ejecuta el CLI de Stellar
#   bash scripts/contratos.sh script <archivo>     ejecuta un script con el CLI disponible
#
# Las claves de las cuentas de prueba quedan en el volumen de Docker
# "garantia-stellar", fuera del repositorio.
set -euo pipefail

# El mismo CLI que usa el workflow oficial de stellar.expert.
CLI_VERSION=28.1.0
# Versión fija de Rust para las pruebas locales. El wasm desplegado sale del release oficial.
RUST_VERSION=1.99.1
raiz="$(pwd -W 2>/dev/null || pwd)"
export MSYS_NO_PATHCONV=1

docker run --rm \
  -v "${raiz}:/work" \
  -v garantia-cargo:/usr/local/cargo/registry \
  -v garantia-target:/cache \
  -v garantia-bin28:/opt/bin \
  -v garantia-stellar:/root/.config/stellar \
  -e CARGO_TARGET_DIR=/cache \
  -e CLI_VERSION="${CLI_VERSION}" \
  -w /work \
  "rust:${RUST_VERSION}" bash -c '
    set -e
    export PATH="/opt/bin:${PATH}"
    if [ ! -x /opt/bin/stellar ]; then
      curl -sSfL "https://github.com/stellar/stellar-cli/releases/download/v${CLI_VERSION}/stellar-cli-${CLI_VERSION}-x86_64-unknown-linux-gnu.tar.gz" \
        | tar -xz -C /opt/bin stellar
    fi
    accion="${1:?uso: contratos.sh test|build|stellar|script <args...>}"
    shift
    # El CLI de Stellar necesita estas librerías, que la imagen no trae.
    apt-get update -qq >/dev/null && apt-get install -y -qq libdbus-1-3 libudev1 >/dev/null 2>&1
    rustup target add wasm32v1-none >/dev/null 2>&1
    compilar() {
      stellar contract build --optimize >/dev/null
      mkdir -p wasm
      cp /cache/wasm32v1-none/release/*.wasm wasm/
    }
    case "${accion}" in
      test)
        # Los tests de garantías usan el wasm del recibo, que se despliega desde el constructor.
        compilar
        # Se prueba en una copia adentro del contenedor: cada test guarda una foto
        # de la red, y en la carpeta compartida eso tarda minutos en vez de segundos.
        mkdir -p /tmp/repo
        cp -r contracts wasm Cargo.toml Cargo.lock /tmp/repo/
        cd /tmp/repo
        cargo test "$@" ;;
      build)
        compilar
        sha256sum wasm/*.wasm ;;
      stellar)
        stellar "$@" ;;
      script)
        bash "$@" ;;
      *)
        echo "acción desconocida: ${accion}" >&2
        exit 2 ;;
    esac
  ' _ "$@"
