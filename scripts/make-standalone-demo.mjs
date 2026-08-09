/*
 * Generate demo/standalone.html: a single self-contained file with the
 * demo app (bundled from demo/app.js + src/browser.js + the vendored WASI
 * shim by esbuild) and lg2.wasm (base64) inlined. Works from file:// with
 * no server.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const path = (p) => new URL(p, new URL("..", import.meta.url));

let wasm;
try {
	wasm = await readFile(path("dist/lg2.wasm"));
} catch {
	console.error("error: dist/lg2.wasm not found. Run `npm run build` first.");
	process.exit(1);
}

const bundle = buildSync({
	entryPoints: [fileURLToPath(path("demo/app.js"))],
	bundle: true,
	minify: true,
	format: "iife",
	write: false,
	absWorkingDir: root,
	/*
	 * browser.js's default-wasm URL uses import.meta.url, which is empty
	 * in an IIFE — but that branch is unreachable here: the standalone
	 * page always passes the embedded wasm bytes (LG2_WASM_BASE64).
	 */
	logOverride: { "empty-import-meta": "silent" },
}).outputFiles[0].text;

const html = await readFile(path("demo/index.html"), "utf-8");
const scriptTag = '<script type="module" src="app.js"></script>';
if (!html.includes(scriptTag)) {
	console.error(`error: expected ${scriptTag} in demo/index.html`);
	process.exit(1);
}

/*
 * The bundle is an IIFE (no imports left), so a plain inline script works;
 * the wasm is handed over via window.LG2_WASM_BASE64, which app.js checks.
 */
const standalone = html.replace(scriptTag, [
	`<script>window.LG2_WASM_BASE64 = "${wasm.toString("base64")}";</script>`,
	"<script>",
	bundle,
	"</script>",
].join("\n"));

await writeFile(path("demo/standalone.html"), standalone);
console.log(`Generated demo/standalone.html (${(standalone.length / 1024 / 1024).toFixed(1)} MB)`);
