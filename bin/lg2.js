#!/usr/bin/env node
/*
 * CLI wrapper: `npx wasi-git <cmd> ...` runs lg2.wasm via node:wasi with
 * the current directory mounted at guest "/".
 */
import { runLg2 } from "../src/node.js";

const args = process.argv.slice(2);
process.exit(await runLg2(args.length ? args : ["--help"]));
