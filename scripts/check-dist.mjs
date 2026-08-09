/* prepack guard: refuse to publish a package without a valid lg2.wasm. */
import { readFile } from "node:fs/promises";

const url = new URL("../dist/lg2.wasm", import.meta.url);

let bytes;
try {
	bytes = await readFile(url);
} catch {
	console.error("error: dist/lg2.wasm is missing. Run `npm run setup && npm run build` first.");
	process.exit(1);
}

const magic = [0x00, 0x61, 0x73, 0x6d]; /* "\0asm" */
if (bytes.length < 8 || !magic.every((b, i) => bytes[i] === b)) {
	console.error("error: dist/lg2.wasm is not a WebAssembly module. Re-run `npm run build`.");
	process.exit(1);
}

console.log(`dist/lg2.wasm OK (${(bytes.length / 1024 / 1024).toFixed(1)} MB)`);
