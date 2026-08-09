#!/usr/bin/env bash
# End-to-end smoke test for lg2.wasm under a wasip1 runtime (wasmtime).
set -euo pipefail
cd "$(dirname "$0")"

LG2="$(cd .. && pwd)/build/examples/lg2"
RUNTIME="${RUNTIME:-wasmtime}"

if [ ! -f "$LG2" ]; then
	echo "error: $LG2 not found. Run ../build.sh first." >&2
	exit 1
fi

rm -rf work
mkdir -p work
cd work

run() { "$RUNTIME" run --dir=.::/ --env HOME=/ "$LG2" "$@"; }

echo "== init =="
run init .
test -d .git

echo "== config =="
run config user.name "WASI Tester"
run config user.email "wasi@example.com"

echo "== add / commit =="
echo "hello wasi git" > hello.txt
run add hello.txt
run commit -m "first commit from wasip1"

echo "== log =="
run log | grep -q "first commit from wasip1"

echo "== status / diff =="
echo "second line" >> hello.txt
run status | grep -q "modified:   hello.txt"
run diff | grep -q "+second line"

echo "== checkout -b =="
run checkout -b feature

echo "== local clone =="
cd ..
rm -rf work-clone
run() { "$RUNTIME" run --dir=.::/ --env HOME=/ "$LG2" "$@"; }
run clone work work-clone > /dev/null
test -f work-clone/hello.txt

echo "== validate with system git (if available) =="
if command -v git > /dev/null; then
	git -C work fsck
	git -C work log --oneline | grep -q "first commit from wasip1"
fi

echo
echo "All smoke tests passed."
