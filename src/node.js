/*
 * Node.js entry point: runs lg2.wasm with the built-in node:wasi host
 * against the real filesystem.
 *
 * The guest sees a single preopen mounted at "/" (options.dir, defaulting
 * to process.cwd()), matching how the binary is run under wasmtime:
 *   wasmtime run --dir=<dir>::/ --env HOME=/ lg2.wasm <args>
 * Paths passed in `args` must be guest paths (relative to that mount).
 */
import { WASI } from "node:wasi";
import { readFile } from "node:fs/promises";

export const LG2_WASM_URL = new URL("../dist/lg2.wasm", import.meta.url);

let modulePromise = null;

/** Compile (once) and return the lg2 WebAssembly.Module. */
export function loadModule() {
	modulePromise ??= readFile(LG2_WASM_URL).then((buf) => WebAssembly.compile(buf));
	return modulePromise;
}

/**
 * Run one lg2 command.
 *
 * @param {string[]} args    e.g. ["init", "."] or ["commit", "-m", "msg"]
 * @param {object} [options]
 * @param {string} [options.dir]   host directory mounted at guest "/" (default: cwd)
 * @param {object} [options.env]   guest environment (default: { HOME: "/" })
 * @param {number} [options.stdin] fd for guest stdin  (default: 0)
 * @param {number} [options.stdout] fd for guest stdout (default: 1)
 * @param {number} [options.stderr] fd for guest stderr (default: 2)
 * @returns {Promise<number>} the command's exit code
 */
export async function runLg2(args, options = {}) {
	const wasi = new WASI({
		version: "preview1",
		args: ["lg2", ...args],
		env: options.env ?? { HOME: "/" },
		preopens: { "/": options.dir ?? process.cwd() },
		stdin: options.stdin ?? 0,
		stdout: options.stdout ?? 1,
		stderr: options.stderr ?? 2,
		returnOnExit: true,
	});

	const instance = await WebAssembly.instantiate(
		await loadModule(), wasi.getImportObject());

	return wasi.start(instance);
}
