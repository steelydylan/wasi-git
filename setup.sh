#!/usr/bin/env bash
#
# Fetch libgit2 and apply the WASI (wasm32-wasip1) patches.
#
# The approach mirrors wasm-git (https://github.com/petersalomonsen/wasm-git),
# the best-known emscripten build of a git implementation: download a pristine
# libgit2 release, then overlay a small set of patched files. Where wasm-git
# swaps in emscripten HTTP transports, we swap in WASI stubs instead.
set -euo pipefail
cd "$(dirname "$0")"

LIBGIT2_VERSION=1.9.4

if [ ! -d libgit2 ]; then
	echo "Downloading libgit2 v${LIBGIT2_VERSION}..."
	curl -fsSL "https://github.com/libgit2/libgit2/archive/refs/tags/v${LIBGIT2_VERSION}.tar.gz" -o libgit2.tar.gz
	tar xzf libgit2.tar.gz
	mv "libgit2-${LIBGIT2_VERSION}" libgit2
	rm libgit2.tar.gz
fi

echo "Applying lg2 CLI examples (derived from wasm-git)..."
cp patches/examples/*.c patches/examples/*.h libgit2/examples/
cp patches/examples/CMakeLists.txt libgit2/examples/CMakeLists.txt

echo "Applying WASI replacements..."
# wasip1 has no outbound sockets / netdb.h: stub out the socket stream
cp patches/wasi/socket.c libgit2/src/libgit2/streams/socket.c
# wasip1 has no fork/exec/sys/wait.h: git_process is unused with USE_SSH=OFF
cp patches/wasi/process.c libgit2/src/util/unix/process.c
# stubs for getuid/geteuid/getpwuid_r etc. (picked up by the util source glob)
cp patches/wasi/wasi_shim.c libgit2/src/util/wasi_shim.c
# wasm32: pick type-generic overflow builtins (size_t is unsigned long)
cp patches/wasi/integer.h libgit2/src/util/integer.h

# libgit2 compiles as C90; allow gnu90 so wasi-libc headers keep working
for f in libgit2/src/libgit2/CMakeLists.txt libgit2/src/util/CMakeLists.txt libgit2/examples/CMakeLists.txt; do
	grep -q "CMAKE_C90_STANDARD_COMPILE_OPTION" "$f" || \
		echo 'set(CMAKE_C90_STANDARD_COMPILE_OPTION "-std=gnu90")' >> "$f"
done

echo "Done. Next: ./build.sh"
