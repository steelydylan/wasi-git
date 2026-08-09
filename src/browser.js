/*
 * Browser entry point: runs lg2.wasm on top of the vendored
 * @bjorn3/browser_wasi_shim with an in-memory filesystem that persists
 * across commands — one WasiGit instance ≈ one working directory.
 *
 *   import { WasiGit } from "wasi-git";
 *   const git = new WasiGit({ wasm: "/node_modules/wasi-git/dist/lg2.wasm" });
 *   await git.run("init", ".");
 *   git.writeFile("hello.txt", "hi\n");
 *   await git.run("add", "hello.txt");
 *   const { stdout } = await git.run("log");
 */
import {
	WASI, WASIProcExit, File, Directory, OpenFile, PreopenDirectory, ConsoleStdout,
} from "./wasi_shim_esm.js";

const ERRNO_INVAL = 28, ERRNO_NOTSUP = 58;
const ALL_RIGHTS = (1n << 30n) - 1n;

export class WasiGit {
	/**
	 * @param {object} [options]
	 * @param {WebAssembly.Module|BufferSource|Response|string|URL} [options.wasm]
	 *   the lg2 module or where to fetch it (default: dist/lg2.wasm next to
	 *   this package — note that bundlers may not preserve that layout, in
	 *   which case pass an explicit URL)
	 * @param {string[]} [options.env] guest environment (default: ["HOME=/"])
	 */
	constructor(options = {}) {
		this.wasmSource = options.wasm ?? new URL("../dist/lg2.wasm", import.meta.url);
		this.env = options.env ?? ["HOME=/"];
		/** @type {Map<string, File|Directory>} guest "/" contents */
		this.root = new Map();
		this.modulePromise = null;
	}

	loadModule() {
		this.modulePromise ??= (async () => {
			const src = this.wasmSource;
			if (src instanceof WebAssembly.Module) return src;
			if (typeof src === "string" || src instanceof URL)
				return WebAssembly.compileStreaming(fetch(src));
			if (typeof Response !== "undefined" && src instanceof Response)
				return WebAssembly.compileStreaming(src);
			return WebAssembly.compile(src);
		})();
		return this.modulePromise;
	}

	/**
	 * Run one lg2 command against this instance's filesystem.
	 * @param {...string} args e.g. run("commit", "-m", "msg")
	 * @returns {Promise<{code: number, stdout: string, stderr: string}>}
	 */
	async run(...args) {
		const module = await this.loadModule();
		const stdout = [], stderr = [];
		const fds = [
			new OpenFile(new File([])),
			ConsoleStdout.lineBuffered((line) => stdout.push(line)),
			ConsoleStdout.lineBuffered((line) => stderr.push(line)),
			new PreopenDirectory("/", this.root),
		];
		const wasi = new WASI(["lg2", ...args], this.env, fds, { debug: false });

		/*
		 * Two compatibility fixes between wasi-libc and browser_wasi_shim:
		 * 1. the shim answers path_readlink with ENOTSUP, but wasi-libc's
		 *    realpath() requires EINVAL for "exists but not a symlink";
		 * 2. the shim reports zero rights in fd_fdstat_get, which makes
		 *    wasi-libc's open(O_RDONLY) fail before reaching path_open.
		 */
		let memory = null;
		const imports = { ...wasi.wasiImport };
		const origReadlink = imports.path_readlink;
		imports.path_readlink = (...a) => {
			const ret = origReadlink(...a);
			return ret === ERRNO_NOTSUP ? ERRNO_INVAL : ret;
		};
		const origFdstatGet = imports.fd_fdstat_get;
		imports.fd_fdstat_get = (fd, ptr) => {
			const ret = origFdstatGet(fd, ptr);
			if (ret === 0 && memory) {
				const view = new DataView(memory.buffer);
				view.setBigUint64(ptr + 8, ALL_RIGHTS, true);
				view.setBigUint64(ptr + 16, ALL_RIGHTS, true);
			}
			return ret;
		};

		const instance = await WebAssembly.instantiate(module, {
			wasi_snapshot_preview1: imports,
		});
		memory = instance.exports.memory;

		let code;
		try {
			code = wasi.start(instance);
		} catch (e) {
			if (!(e instanceof WASIProcExit)) throw e;
			code = e.code;
		}
		return { code, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
	}

	/* ---- in-memory filesystem helpers (paths relative to guest "/") ---- */

	#parts(path) {
		return path.split("/").filter((s) => s !== "" && s !== ".");
	}

	#lookup(path) {
		let entry = null;
		let map = this.root;
		for (const part of this.#parts(path)) {
			if (!(map instanceof Map)) return null;
			entry = map.get(part);
			if (entry === undefined) return null;
			map = entry.contents;
		}
		return entry;
	}

	/** Create/overwrite a file; parent directories are created as needed. */
	writeFile(path, data) {
		const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
		const parts = this.#parts(path);
		const name = parts.pop();
		if (!name) throw new Error("writeFile: empty path");
		let map = this.root;
		for (const part of parts) {
			let entry = map.get(part);
			if (entry === undefined) {
				entry = new Directory(new Map());
				map.set(part, entry);
			}
			if (!(entry.contents instanceof Map))
				throw new Error(`writeFile: ${part} is not a directory`);
			map = entry.contents;
		}
		map.set(name, new File(bytes));
	}

	/** @returns {Uint8Array|null} a copy — mutating it cannot corrupt the guest fs */
	readFile(path) {
		const entry = this.#lookup(path);
		return entry && entry.data instanceof Uint8Array ? entry.data.slice() : null;
	}

	/** @returns {string|null} */
	readTextFile(path) {
		const data = this.readFile(path);
		return data === null ? null : new TextDecoder().decode(data);
	}

	/** @returns {string[]|null} entries, directories suffixed with "/" */
	ls(path = "/") {
		const map = this.#parts(path).length === 0
			? this.root
			: this.#lookup(path)?.contents;
		if (!(map instanceof Map)) return null;
		return [...map.entries()]
			.map(([name, e]) => (e.contents instanceof Map ? name + "/" : name))
			.sort();
	}

	/** Delete a file or (recursively) a directory subtree.
	 * @returns {boolean} true if something was deleted */
	rm(path) {
		const parts = this.#parts(path);
		const name = parts.pop();
		if (!name) return false;
		const map = parts.length === 0 ? this.root : this.#lookup(parts.join("/"))?.contents;
		return map instanceof Map ? map.delete(name) : false;
	}
}
