/** Browser entry point: runs lg2.wasm on an in-memory WASI filesystem. */

export type WasmSource =
	| WebAssembly.Module
	| BufferSource
	| Response
	| string
	| URL;

export interface WasiGitOptions {
	/**
	 * The lg2 module or where to fetch it. Defaults to dist/lg2.wasm next
	 * to this package; pass an explicit URL when a bundler rewrites asset
	 * paths.
	 */
	wasm?: WasmSource;
	/** Guest environment (default: ["HOME=/"]). */
	env?: string[];
}

export interface RunResult {
	code: number;
	stdout: string;
	stderr: string;
}

/**
 * One WasiGit instance ≈ one working directory: an in-memory filesystem
 * that persists across run() calls.
 */
export class WasiGit {
	constructor(options?: WasiGitOptions);

	/** Compile (once) and return the lg2 WebAssembly.Module. */
	loadModule(): Promise<WebAssembly.Module>;

	/** Run one lg2 command, e.g. run("commit", "-m", "msg"). */
	run(...args: string[]): Promise<RunResult>;

	/** Create/overwrite a file; parent directories are created as needed. */
	writeFile(path: string, data: string | Uint8Array): void;

	/** Read a file, or null if it does not exist. Returns a copy. */
	readFile(path: string): Uint8Array | null;

	/** Read a file as UTF-8 text, or null if it does not exist. */
	readTextFile(path: string): string | null;

	/** List a directory (directories suffixed with "/"), or null. */
	ls(path?: string): string[] | null;

	/** Delete a file or (recursively) a directory subtree. */
	rm(path: string): boolean;
}
