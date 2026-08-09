#!/usr/bin/env bash
# Generate demo/standalone.html: a single self-contained file with the WASI
# shim, the demo app and lg2.wasm (base64) all inlined. Works from file://
# with no server.
set -euo pipefail
cd "$(dirname "$0")/.."

WASM="${1:-build/examples/lg2}"
OUT=demo/standalone.html

[ -f "$WASM" ] || { echo "error: $WASM not found. Run ./build.sh first." >&2; exit 1; }

WASM_B64=$(base64 < "$WASM" | tr -d '\n')

{
	# Everything up to (but not including) the external script tags
	sed '/<script src="wasi_shim.js"><\/script>/,$d' demo/index.html

	printf '<script>\n'
	cat demo/wasi_shim.js
	printf '\n</script>\n'

	printf '<script>window.LG2_WASM_BASE64 = "%s";</script>\n' "$WASM_B64"

	printf '<script>\n'
	cat demo/app.js
	printf '\n</script>\n'

	printf '</body>\n</html>\n'
} > "$OUT"

echo "Generated $OUT ($(du -h "$OUT" | cut -f1))"
