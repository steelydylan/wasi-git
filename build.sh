#!/usr/bin/env bash
#
# Build lg2.wasm (libgit2 + lg2 CLI) for wasm32-wasip1 with wasi-sdk.
#
# Usage:
#   WASI_SDK_PATH=/path/to/wasi-sdk ./build.sh [Debug|Release]
#
# If WASI_SDK_PATH is not set, ./toolchain/wasi-sdk and /opt/wasi-sdk are
# tried in that order (see scripts/get-wasi-sdk.sh).
set -euo pipefail
cd "$(dirname "$0")"

BUILD_TYPE="${1:-Release}"

if [ -z "${WASI_SDK_PATH:-}" ]; then
	for candidate in "$(pwd)/toolchain/wasi-sdk" /opt/wasi-sdk; do
		if [ -d "$candidate" ]; then
			WASI_SDK_PATH="$candidate"
			break
		fi
	done
fi
if [ -z "${WASI_SDK_PATH:-}" ] || [ ! -f "$WASI_SDK_PATH/share/cmake/wasi-sdk-p1.cmake" ]; then
	echo "error: wasi-sdk not found. Run scripts/get-wasi-sdk.sh or set WASI_SDK_PATH." >&2
	exit 1
fi

if [ ! -d libgit2 ]; then
	echo "error: libgit2 sources not found. Run ./setup.sh first." >&2
	exit 1
fi

SHIM_DIR="$(pwd)/patches/wasi"

# NO_MMAP / NO_READDIR_R: use libgit2's portable fallbacks (WASI has neither).
# _WASI_EMULATED_*: enable wasi-libc's emulation of signal/getpid/clock APIs.
WASI_C_FLAGS="-DNO_MMAP -DNO_READDIR_R \
 -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID \
 -I${SHIM_DIR}/include -include ${SHIM_DIR}/wasi_shim.h"
# libgit2 keeps multi-KB path buffers on the stack; the wasm-ld default of
# 64KB overflows almost immediately, so reserve a comfortable 8MB.
WASI_LINK_FLAGS="-lwasi-emulated-signal -lwasi-emulated-process-clocks -lwasi-emulated-getpid \
 -Wl,-z,stack-size=8388608"

cmake -S libgit2 -B build -G Ninja \
	-DCMAKE_TOOLCHAIN_FILE="$WASI_SDK_PATH/share/cmake/wasi-sdk-p1.cmake" \
	-DWASI_SDK_PREFIX="$WASI_SDK_PATH" \
	-DCMAKE_BUILD_TYPE="$BUILD_TYPE" \
	-DCMAKE_C_FLAGS="$WASI_C_FLAGS" \
	-DCMAKE_EXE_LINKER_FLAGS="$WASI_LINK_FLAGS" \
	-DBUILD_SHARED_LIBS=OFF \
	-DUSE_THREADS=OFF \
	-DUSE_HTTPS=OFF \
	-DUSE_SSH=OFF \
	-DUSE_NSEC=OFF \
	-DREGEX_BACKEND=regcomp \
	-DUSE_BUNDLED_ZLIB=ON \
	-DBUILD_TESTS=OFF \
	-DBUILD_CLI=OFF \
	-DBUILD_EXAMPLES=ON \
	-DSONAME=OFF

cmake --build build --target lg2

LG2="$(find build -maxdepth 2 -name 'lg2*' -type f | head -1)"
mkdir -p dist
cp "$LG2" demo/lg2.wasm
cp "$LG2" dist/lg2.wasm
echo
echo "Built: $LG2 (copied to demo/lg2.wasm and dist/lg2.wasm)"
echo "Try:   wasmtime run --dir=. \"$LG2\" --help"
