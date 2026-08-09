/* Node API test: init/config/add/commit/log through node:wasi. */
import assert from "node:assert/strict";
import { mkdtemp, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runLg2 } from "../src/node.js";

const dir = await mkdtemp(join(tmpdir(), "wasi-git-test-"));

try {
	assert.equal(await runLg2(["init", "."], { dir }), 0, "init");
	await access(join(dir, ".git"));

	assert.equal(await runLg2(["config", "user.name", "Node Tester"], { dir }), 0, "config name");
	assert.equal(await runLg2(["config", "user.email", "node@example.com"], { dir }), 0, "config email");

	await writeFile(join(dir, "hello.txt"), "hello from node:wasi\n");
	assert.equal(await runLg2(["add", "hello.txt"], { dir }), 0, "add");
	assert.equal(await runLg2(["commit", "-m", "commit via node:wasi"], { dir }), 0, "commit");
	assert.equal(await runLg2(["log"], { dir }), 0, "log");

	console.log("node-api.test.mjs: all assertions passed");
} finally {
	await rm(dir, { recursive: true, force: true });
}
