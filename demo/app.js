/*
 * wasi-git browser demo — a terminal-style UI on top of the library's
 * WasiGit class (src/browser.js). All git/WASI/filesystem logic lives in
 * the library; this file only renders the terminal and dispatches input.
 *
 * Served during development from the repo root (npm run demo), so the
 * relative import below resolves. The standalone build bundles it with
 * esbuild instead (scripts/make-standalone-demo.mjs).
 */
import { WasiGit } from "../src/browser.js";

const term = document.getElementById("term");
const input = document.getElementById("cmd");
const runDemoBtn = document.getElementById("run-demo");
const statusEl = document.getElementById("status");

/* The standalone single-file build embeds the wasm as base64. */
const embedded = window.LG2_WASM_BASE64
	? Uint8Array.from(atob(window.LG2_WASM_BASE64), (c) => c.charCodeAt(0))
	: null;

const git = new WasiGit(embedded ? { wasm: embedded } : {});

const print = (text, cls) => {
	const line = document.createElement("div");
	line.className = "line" + (cls ? " " + cls : "");
	line.textContent = text;
	term.appendChild(line);
	term.scrollTop = term.scrollHeight;
};

const HELP = [
	"Built-in commands (handled in JavaScript):",
	"  help                     show this help",
	"  ls [dir]                 list directory",
	"  cat <file>               print file contents",
	"  write <file> <text...>   create/overwrite a file",
	"  rm <file>                delete a file",
	"  clear                    clear the terminal",
	"",
	"Everything else is passed to lg2.wasm (libgit2 on wasip1), e.g.:",
	"  init .",
	"  config user.name Ada",
	"  config user.email ada@example.com",
	"  add hello.txt",
	"  commit -m \"message\"",
	"  log / status / diff / branch …",
];

function tokenize(line) {
	const tokens = [];
	const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
	let m;
	while ((m = re.exec(line)) !== null) tokens.push(m[1] ?? m[2] ?? m[3]);
	return tokens;
}

async function execute(line) {
	const args = tokenize(line);
	if (args.length === 0) return;
	const [cmd, ...rest] = args;

	switch (cmd) {
	case "help":
		HELP.forEach((l) => print(l, "muted"));
		return;
	case "clear":
		term.replaceChildren();
		return;
	case "ls": {
		const entries = git.ls(rest[0] ?? "/");
		if (entries === null) print(`ls: ${rest[0]}: not a directory`, "err");
		else entries.forEach((e) => print(e));
		return;
	}
	case "cat": {
		const text = rest[0] ? git.readTextFile(rest[0]) : null;
		if (text === null) print(`cat: ${rest[0] ?? ""}: no such file`, "err");
		else print(text);
		return;
	}
	case "write": {
		if (rest.length < 2) { print("usage: write <file> <text...>", "err"); return; }
		git.writeFile(rest[0], rest.slice(1).join(" ") + "\n");
		print(`wrote ${rest[0]}`, "muted");
		return;
	}
	case "rm": {
		if (!rest[0] || !git.rm(rest[0])) print(`rm: ${rest[0] ?? ""}: no such file`, "err");
		return;
	}
	default: {
		const { code, stdout, stderr } = await git.run(...args);
		if (stdout) stdout.split("\n").forEach((l) => print(l));
		if (stderr) stderr.split("\n").forEach((l) => print(l, "err"));
		if (code !== 0) print(`(exit code ${code})`, "muted");
	}
	}
}

async function submit(line) {
	print(`wasi-git$ ${line}`, "prompt");
	input.disabled = true;
	try {
		await execute(line);
	} catch (e) {
		print(String(e), "err");
	}
	input.disabled = false;
	input.focus();
}

const history = [];
let historyPos = 0;

input.addEventListener("keydown", (e) => {
	if (e.key === "Enter") {
		const line = input.value.trim();
		input.value = "";
		if (line) {
			history.push(line);
			historyPos = history.length;
			submit(line);
		}
	} else if (e.key === "ArrowUp") {
		if (historyPos > 0) input.value = history[--historyPos];
		e.preventDefault();
	} else if (e.key === "ArrowDown") {
		input.value = historyPos < history.length - 1 ? history[++historyPos] : "";
		e.preventDefault();
	}
});

const DEMO_SCRIPT = [
	"init .",
	"config user.name Browser-Tester",
	"config user.email demo@wasi-git.example",
	"write hello.txt Hello from libgit2 on wasm32-wasip1!",
	"add hello.txt",
	'commit -m "first commit, made entirely in your browser"',
	"log",
	"write hello.txt Hello again — now with a second revision.",
	"status",
	"diff",
];

runDemoBtn.addEventListener("click", async () => {
	runDemoBtn.disabled = true;
	for (const line of DEMO_SCRIPT) {
		await submit(line);
		await new Promise((r) => setTimeout(r, 150));
	}
	runDemoBtn.disabled = false;
});

statusEl.textContent = "loading lg2.wasm…";
git.loadModule().then(
	() => {
		statusEl.textContent = "ready";
		print("lg2.wasm loaded — libgit2 (wasm32-wasip1) is ready.", "muted");
		print('Type "help", or press "Run demo script".', "muted");
	},
	(e) => {
		statusEl.textContent = "failed to load lg2.wasm";
		print("Failed to load lg2.wasm: " + e, "err");
		print("Run `npm run build` first, then `npm run demo`.", "err");
	},
);
