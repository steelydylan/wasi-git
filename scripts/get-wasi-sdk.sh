#!/usr/bin/env bash
# Download wasi-sdk into ./toolchain/wasi-sdk for the current platform.
set -euo pipefail
cd "$(dirname "$0")/.."

WASI_SDK_VERSION="${WASI_SDK_VERSION:-33}"

case "$(uname -s)-$(uname -m)" in
	Darwin-arm64)  suffix=arm64-macos ;;
	Darwin-x86_64) suffix=x86_64-macos ;;
	Linux-x86_64)  suffix=x86_64-linux ;;
	Linux-aarch64) suffix=arm64-linux ;;
	*) echo "error: unsupported platform $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac

url="https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-${WASI_SDK_VERSION}/wasi-sdk-${WASI_SDK_VERSION}.0-${suffix}.tar.gz"

mkdir -p toolchain
echo "Downloading ${url}..."
curl -fsSL "$url" -o toolchain/wasi-sdk.tar.gz
tar xzf toolchain/wasi-sdk.tar.gz -C toolchain
rm toolchain/wasi-sdk.tar.gz
ln -sfn "wasi-sdk-${WASI_SDK_VERSION}.0-${suffix}" toolchain/wasi-sdk

echo "wasi-sdk installed at toolchain/wasi-sdk"
