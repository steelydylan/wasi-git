# wasi-git

**libgit2 + the `lg2` CLI compiled to `wasm32-wasip1`** — a WASI preview 1 port of the
approach used by [wasm-git](https://github.com/petersalomonsen/wasm-git), the best-known
emscripten build of a git implementation.

Where wasm-git compiles libgit2 with emscripten (JS glue, MEMFS, XHR transports), this
project compiles the same libgit2 + patched-examples stack with the plain
[wasi-sdk](https://github.com/WebAssembly/wasi-sdk), producing a single standard
`lg2.wasm` that runs in **any wasip1 runtime** — wasmtime, wasmer, Node.js, or the
browser via a WASI shim — with no emscripten runtime at all.

```console
$ wasmtime run --dir=.::/ --env HOME=/ build/examples/lg2 init .
Initialized empty Git repository in /
$ wasmtime run --dir=.::/ --env HOME=/ build/examples/lg2 add hello.txt
$ wasmtime run --dir=.::/ --env HOME=/ build/examples/lg2 commit -m "hello from wasip1"
$ git log --oneline        # the repo is valid for regular git, too
b851984 first commit from wasip1
```

## Quick start

```sh
npm run setup   # downloads wasi-sdk (into ./toolchain) + libgit2 v1.9.4, applies WASI patches
npm run build   # -> build/examples/lg2 (lg2.wasm), also copied to demo/
npm test        # init/add/commit/log/diff/clone under wasmtime + git fsck
npm run demo    # serves the browser demo at http://localhost:8000/
```

(Or run the underlying scripts directly: `scripts/get-wasi-sdk.sh`, `./setup.sh`,
`./build.sh`, `test/smoke.sh`. A pre-installed SDK can be pointed to with
`WASI_SDK_PATH=/path/to/wasi-sdk`.)

## Use as an npm library

The package ships a prebuilt `dist/lg2.wasm` plus thin hosts for Node and browsers.

**CLI** (current directory is mounted at guest `/`):

```console
$ npx wasi-git init .
$ npx wasi-git add hello.txt
$ npx wasi-git commit -m "hello"
```

**Node** (`node:wasi`, real filesystem):

```js
import { runLg2 } from "wasi-git";           // resolves to wasi-git/node

await runLg2(["init", "."], { dir: "/path/to/repo" }); // dir -> guest "/"
await runLg2(["commit", "-m", "msg"], { dir: "/path/to/repo" });
```

**Browser** (vendored WASI shim, persistent in-memory filesystem):

```js
import { WasiGit } from "wasi-git";          // resolves to wasi-git/browser

const git = new WasiGit();                    // or { wasm: "/path/to/lg2.wasm" }
await git.run("init", ".");
await git.run("config", "user.name", "Ada");
await git.run("config", "user.email", "ada@example.com");
git.writeFile("hello.txt", "hi\n");
await git.run("add", "hello.txt");
const { code, stdout, stderr } = await git.run("log");
```

`WasiGit` also exposes `readFile` / `readTextFile` / `writeFile` / `ls` / `rm` for the
in-memory tree, and accepts a precompiled `WebAssembly.Module`, `Response`, bytes or URL
as the `wasm` option (pass an explicit URL when your bundler rewrites asset paths).

## Browser demo

```sh
npm run demo
# open http://localhost:8000/demo/
```

`demo/index.html` is an interactive terminal built on the library's `WasiGit` class —
the exact same `lg2.wasm`, run in the browser with
[@bjorn3/browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim) (vendored, MIT)
and an in-memory filesystem that persists across commands. Press **“Run demo script”**
to watch init → config → add → commit → log → diff happen entirely client-side.

`npm run demo:standalone` bundles the demo with esbuild into `demo/standalone.html` —
a single self-contained file (app + shim + base64 wasm) that also works from `file://`.

The library applies two small syscall-compatibility fixes in JS (see `src/browser.js`):
`path_readlink` ENOTSUP→EINVAL for wasi-libc's `realpath()`, and full rights reporting
in `fd_fdstat_get` so wasi-libc's `open(O_RDONLY)` does not fail against the shim's
zero-rights fdstat.

## What the port consists of

`setup.sh` downloads a pristine libgit2 v1.9.4 and overlays:

| Patch | Why |
|---|---|
| `patches/examples/*` | wasm-git's patched libgit2 examples: the `lg2` git-like CLI (adds `reset`/`revert`, `checkout -b`, push refspec from HEAD, …), with a WASI-aware `CMakeLists.txt` (no `-lpthread`) |
| `patches/wasi/socket.c` | replaces `streams/socket.c` — wasip1 has no outbound sockets and wasi-libc has no `<netdb.h>`; network streams fail cleanly at runtime |
| `patches/wasi/process.c` | replaces `unix/process.c` — no `fork`/`exec`/`<sys/wait.h>` on WASI; unused with `USE_SSH=OFF` |
| `patches/wasi/wasi_shim.c` + `wasi_shim.h` | stubs for `getuid`/`geteuid`/`getppid`/`getpgid`/`getsid`/`getpwuid_r` (WASI has no users/processes) |
| `patches/wasi/include/pwd.h` | minimal `<pwd.h>` for `sysdir.c` |
| `patches/wasi/integer.h` | wasm32 fix: `size_t` is `unsigned long`, so upstream's `SIZE_MAX == UINT_MAX` branch picks the wrong overflow builtin; use the type-generic ones |

`build.sh` configures with the wasi-sdk `wasi-sdk-p1.cmake` toolchain and:

- `-DNO_MMAP -DNO_READDIR_R` — libgit2's own portable fallbacks (originally for AMIGA)
- `-D_WASI_EMULATED_SIGNAL/-PROCESS_CLOCKS/-GETPID` + the matching emulation libs
- `-Wl,-z,stack-size=8388608` — the 64KB wasm-ld default overflows libgit2's on-stack path buffers immediately
- `USE_THREADS=OFF`, `USE_HTTPS=OFF`, `USE_SSH=OFF`, `REGEX_BACKEND=regcomp`, bundled zlib

## What works / what doesn't

Works (verified by `test/smoke.sh` and the browser demo): `init`, `config`, `add`,
`commit`, `log`, `status`, `diff`, `checkout -b`, local `clone`, plus the rest of the
lg2 command set operating on local repositories. Repositories it writes pass `git fsck`.

Not available on wasip1: **network transports** (`clone`/`fetch`/`push` over http(s)/git/ssh) —
the preview 1 snapshot has no outbound sockets. Host-side custom transports (e.g. doing
HTTP in JS and feeding libgit2 via `git_transport` callbacks, as wasm-git does) are the
natural extension point.

## CI / releasing

`.github/workflows/ci.yml` builds `lg2.wasm` with wasi-sdk (cached), runs the wasmtime
smoke test, the `node:wasi` API test and `npm pack --dry-run` on every push/PR, and
uploads `lg2.wasm` + the standalone demo as artifacts. Pushing a `v*` tag additionally
publishes the package to npm with provenance (requires an `NPM_TOKEN` repository secret).

## License

libgit2 and the examples are GPLv2 with Linking Exception (see `libgit2/COPYING` after
`setup.sh`), so the npm package — which embeds compiled libgit2 — is published as
`GPL-2.0-only`. The vendored browser shim (`src/wasi_shim_esm.js`) is MIT. The glue in
this repository (scripts, patches, demo, JS hosts) is MIT.
