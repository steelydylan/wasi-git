/*
 * Zero-dependency static server for the demo directory.
 * `application/wasm` matters: WebAssembly.compileStreaming() requires it.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../demo", import.meta.url));
const port = Number(process.env.PORT ?? 8000);

const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".wasm": "application/wasm",
};

createServer(async (req, res) => {
	const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
	const file = join(root, path === "/" ? "index.html" : path);
	if (!file.startsWith(root)) {
		res.writeHead(403).end();
		return;
	}
	try {
		const body = await readFile(file);
		res.writeHead(200, {
			"content-type": TYPES[extname(file)] ?? "application/octet-stream",
			"cache-control": "no-cache",
		});
		res.end(body);
	} catch {
		res.writeHead(404).end("not found");
	}
}).listen(port, () => {
	console.log(`wasi-git demo: http://localhost:${port}/`);
});
