#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import process from "node:process";
import { text } from "node:stream/consumers";
import { processSetting } from "../../../../scripts/node-environment.ts";

const reply = processSetting("counterTestReply");

const record = processSetting("counterTestRecord");

const exitCode = processSetting("counterTestExit");
if (record === undefined) {
  throw new Error("Missing test record path");
}
await writeFile(
  record,
  JSON.stringify({
    args: process.argv.slice(2),
    input: await text(process.stdin),
  }),
);
process.stdout.write(reply ?? "");
process.stderr.write("fake pi diagnostic\n");
process.exitCode = Number(exitCode ?? "0");
