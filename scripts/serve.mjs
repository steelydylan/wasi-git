/*
 * Zero-dependency dev server for the browser demo.
 *
 * Serves the repository root (the demo imports ../src/browser.js and the
 * library loads ../dist/lg2.wasm) and redirects / to the demo page.
 * `application/wasm` matters: WebAssembly.compileStreaming() requires it.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/* resolve() drops the trailing separator so the prefix check below works */
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.PORT ?? 8000);
if (!Number.isInteger(port) || port <= 0) {
	console.error(`error: invalid PORT: ${process.env.PORT}`);
	process.exit(1);
}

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
	if (path === "/" || path === "/index.html") {
		res.writeHead(302, { location: "/demo/" }).end();
		return;
	}
	const file = join(root, path.endsWith("/") ? path + "index.html" : path);
	if (!file.startsWith(root + sep) && file !== join(root, "index.html")) {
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
	console.log(`wasi-git demo: http://localhost:${port}/demo/`);
});
