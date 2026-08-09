/*
 * wasi-git browser demo.
 *
 * Runs lg2.wasm — libgit2 + the lg2 CLI compiled for wasm32-wasip1 — inside
 * the browser using @bjorn3/browser_wasi_shim as the WASI host. The same
 * binary runs unmodified under wasmtime/wasmer on the command line.
 *
 * The in-memory filesystem (a Map of File/Directory nodes) survives across
 * command invocations, so a git repository built by one command is visible
 * to the next, exactly like wasm-git does with emscripten's MEMFS.
 */
(() => {
	const { WASI, WASIProcExit, File, Directory, OpenFile, PreopenDirectory, ConsoleStdout } =
		window.WasiShim;

	const term = document.getElementById("term");
	const input = document.getElementById("cmd");
	const runDemoBtn = document.getElementById("run-demo");
	const statusEl = document.getElementById("status");

	/* Root of the persistent in-memory filesystem (guest "/"). */
	const rootContents = new Map();

	let wasmModule = null;

	const print = (text, cls) => {
		const line = document.createElement("div");
		line.className = "line" + (cls ? " " + cls : "");
		line.textContent = text;
		term.appendChild(line);
		term.scrollTop = term.scrollHeight;
	};

	const setStatus = (text) => { statusEl.textContent = text; };

	/* ---- tiny path helpers over the Map-based filesystem ---- */

	const splitPath = (p) => p.split("/").filter((s) => s !== "" && s !== ".");

	function lookup(path) {
		let node = { contents: rootContents, dir: true };
		let map = rootContents;
		for (const part of splitPath(path)) {
			if (!(map instanceof Map)) return null;
			const entry = map.get(part);
			if (entry === undefined) return null;
			node = entry;
			map = entry.contents ?? entry.data;
		}
		return node;
	}

	function writeFile(path, text) {
		const parts = splitPath(path);
		const name = parts.pop();
		let map = rootContents;
		for (const part of parts) {
			let entry = map.get(part);
			if (entry === undefined) {
				entry = new Directory(new Map());
				map.set(part, entry);
			}
			if (!(entry.contents instanceof Map)) throw new Error(`${part} is not a directory`);
			map = entry.contents;
		}
		map.set(name, new File(new TextEncoder().encode(text)));
	}

	function listDir(path) {
		const node = path === "/" || path === "" ? { contents: rootContents } : lookup(path);
		if (!node || !(node.contents instanceof Map)) return null;
		return [...node.contents.entries()]
			.map(([name, e]) => (e.contents instanceof Map ? name + "/" : name))
			.sort();
	}

	/* ---- running lg2.wasm ---- */

	async function loadModule() {
		if (wasmModule) return wasmModule;
		setStatus("loading lg2.wasm…");
		if (window.LG2_WASM_BASE64) {
			const bin = Uint8Array.from(atob(window.LG2_WASM_BASE64), (c) => c.charCodeAt(0));
			wasmModule = await WebAssembly.compile(bin);
		} else {
			wasmModule = await WebAssembly.compileStreaming(fetch("lg2.wasm"));
		}
		setStatus("ready");
		return wasmModule;
	}

	async function runLg2(args) {
		const module = await loadModule();
		const fds = [
			new OpenFile(new File([])), /* stdin */
			ConsoleStdout.lineBuffered((line) => print(line)),
			ConsoleStdout.lineBuffered((line) => print(line, "err")),
			new PreopenDirectory("/", rootContents),
		];
		const wasi = new WASI(["lg2", ...args], ["HOME=/"], fds, { debug: false });

		/*
		 * Two compatibility fixes between wasi-libc and browser_wasi_shim:
		 *
		 * 1. The shim answers path_readlink with ENOTSUP (58); wasi-libc's
		 *    realpath() expects EINVAL (28) for "exists but is not a
		 *    symlink" and treats anything else as a hard failure, which
		 *    breaks libgit2's path resolution.
		 *
		 * 2. The shim reports fs_rights_base/inheriting as 0 in
		 *    fd_fdstat_get; wasi-libc's open() masks the rights it
		 *    requests against the parent directory's rights and fails
		 *    O_RDONLY opens before ever reaching path_open. Report full
		 *    rights instead (the shim ignores rights when acting).
		 */
		const ERRNO_INVAL = 28, ERRNO_NOTSUP = 58;
		const ALL_RIGHTS = (1n << 30n) - 1n;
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
		try {
			return wasi.start(instance);
		} catch (e) {
			if (e instanceof WASIProcExit) return e.code;
			print(String(e), "err");
			return 1;
		}
	}

	/* ---- shell-ish command dispatch ---- */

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
			const entries = listDir(rest[0] ?? "/");
			if (entries === null) print(`ls: ${rest[0]}: not a directory`, "err");
			else entries.forEach((e) => print(e));
			return;
		}
		case "cat": {
			const node = rest[0] && lookup(rest[0]);
			if (!node || !(node.data instanceof Uint8Array))
				print(`cat: ${rest[0] ?? ""}: no such file`, "err");
			else print(new TextDecoder().decode(node.data));
			return;
		}
		case "write": {
			if (rest.length < 2) { print("usage: write <file> <text...>", "err"); return; }
			writeFile(rest[0], rest.slice(1).join(" ") + "\n");
			print(`wrote ${rest[0]}`, "muted");
			return;
		}
		case "rm": {
			const parts = splitPath(rest[0] ?? "");
			const name = parts.pop();
			const parent = parts.length ? lookup(parts.join("/")) : { contents: rootContents };
			if (!parent || !(parent.contents instanceof Map) || !parent.contents.delete(name))
				print(`rm: ${rest[0] ?? ""}: no such file`, "err");
			return;
		}
		default: {
			const code = await runLg2(args);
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

	/* ---- UI wiring ---- */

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

	loadModule().then(
		() => {
			print("lg2.wasm loaded — libgit2 " + "(wasm32-wasip1) is ready.", "muted");
			print('Type "help", or press "Run demo script".', "muted");
		},
		(e) => {
			setStatus("failed to load lg2.wasm");
			print("Failed to load lg2.wasm: " + e, "err");
			print("Run ./build.sh first, then serve this directory over HTTP.", "err");
		},
	);
})();
