# Deviations from upstream libgit2

The `libgit2/` directory is a vendored copy of upstream libgit2, modified in place
for wasm32-wasip1. Vendoring (instead of downloading at build time) pins the exact
audited bytes in git history — supply-chain changes can only arrive as reviewable
diffs.

## Upstream baseline

- Version: **v1.9.4**
- Tarball: `https://github.com/libgit2/libgit2/archive/refs/tags/v1.9.4.tar.gz`
- SHA-256: `824b73bd13647800fe4b566a1008ae77fea0e3e3424edab632fcfd8c0b14ba8b`
- Pruned (not used by this build): `tests/`, `fuzzers/`, `ci/`, `docs/`, `.github/`,
  `api.docurium`, `.editorconfig`, `.gitattributes`

`scripts/vendor-libgit2.sh` re-imports a pristine pruned upstream tree for upgrades;
after running it, re-apply the modifications below (git shows them as the diff of
the vendor commit vs. the previous tree).

## Modified upstream files

| File | Change |
|---|---|
| `src/libgit2/streams/socket.c` | replaced with a stub: wasip1 has no outbound sockets and wasi-libc has no `<netdb.h>`; network streams fail cleanly at runtime |
| `src/util/unix/process.c` | replaced with an empty TU: no `fork`/`exec`/`<sys/wait.h>` on WASI; `git_process` is unused with `USE_SSH=OFF` |
| `src/util/integer.h` | added `__wasm__` branch using type-generic overflow builtins (`size_t` is `unsigned long` on wasm32, so the `SIZE_MAX == UINT_MAX` branch picks `__builtin_uadd_overflow` and fails to compile) |
| `examples/*` | wasm-git's patched examples: the `lg2` git-like CLI (adds `reset`/`revert`, `checkout -b`, push refspec from HEAD, …) |
| `examples/CMakeLists.txt` | no `-lpthread` when `CMAKE_SYSTEM_NAME` is WASI |
| `src/libgit2/CMakeLists.txt`, `src/util/CMakeLists.txt`, `examples/CMakeLists.txt` | appended `CMAKE_C90_STANDARD_COMPILE_OPTION -std=gnu90` (wasi-libc headers require gnu extensions) |

## Added files (not in upstream)

| File | Purpose |
|---|---|
| `src/util/wasi_shim.c` | stubs for `getuid`/`geteuid`/`getgid`/`getppid`/`getpgid`/`getsid`/`getpwuid_r` (WASI has no users or processes); picked up by the util source glob |
| `src/wasi-compat/wasi_shim.h` | declarations for the stubs, force-included via `-include` (wasi-libc's `unistd.h` hides them behind `__wasilibc_unmodified_upstream`) |
| `src/wasi-compat/pwd.h` | minimal `<pwd.h>` for `sysdir.c` (wasi-libc ships none); on the include path via `-I` |

Build-time configuration (defines, linker flags, CMake options) lives in `build.sh`,
not in the tree — see the comments there.
