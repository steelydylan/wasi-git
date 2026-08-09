/** Node.js entry point: runs lg2.wasm with node:wasi on the real filesystem. */

/** URL of the bundled lg2.wasm module. */
export const LG2_WASM_URL: URL;

/** Compile (once) and return the lg2 WebAssembly.Module. */
export function loadModule(): Promise<WebAssembly.Module>;

export interface RunOptions {
	/** Host directory mounted at guest "/" (default: process.cwd()). */
	dir?: string;
	/** Guest environment (default: { HOME: "/" }). */
	env?: Record<string, string>;
	/** File descriptor for guest stdin (default: 0). */
	stdin?: number;
	/** File descriptor for guest stdout (default: 1). */
	stdout?: number;
	/** File descriptor for guest stderr (default: 2). */
	stderr?: number;
}

/**
 * Run one lg2 command (e.g. ["init", "."]) and resolve with its exit code.
 * Paths in `args` are guest paths, relative to the "/" mount.
 */
export function runLg2(args: string[], options?: RunOptions): Promise<number>;
