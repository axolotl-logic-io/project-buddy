// Vitest 5.1.0 waits forever for createTesters even when the browser
// WebSocket can still answer heartbeat pings. Patch only that RPC (#1293).
import { readFileSync } from "node:fs";
import {
  type LoadFnOutput,
  type LoadHookContext,
  type LoadHookSync,
  registerHooks,
} from "node:module";

const VERSION = "5.1.0";
const BROWSER_ENTRY = import.meta.resolve("@vitest/browser");
const VERSION_FIELD = `"version": "${VERSION}"`;
const RPC_OPTIONS = [
  "\t\t\tpost: (msg) => ws.send(msg),",
  '\t\t\ton: (fn) => ws.on("message", fn),',
  '\t\t\teventNames: ["onCancel", "cdpEvent"],',
  "\t\t\tserialize: (data) => stringify(data, stringifyReplace),",
  "\t\t\tdeserialize: (data) => parse(data, reviveUndefined),",
  "\t\t\ttimeout: -1",
].join("\n");
const DEADLINE_MODULE = import.meta.resolve(
  "../test-env/browser-file-deadline.mts",
);
const PATCHED_RPC_OPTIONS = `${RPC_OPTIONS},
      off: (fn) => ws.off("message", fn),
      onRequest(request, send) {
        if (request.m !== "createTesters") return send();
        const [file] = request.a[0].files;
        return withBrowserFileDeadline(project, file.filepath, send, (error) => {
          vitest._browserSessions.close(options.sessionId);
          rpc.$close(error);
          ws.terminate();
        });
      }`;

registerHooks({
  load(
    url: string,
    context: LoadHookContext,
    nextLoad: Parameters<LoadHookSync>[2],
  ): LoadFnOutput {
    const loaded = nextLoad(url, context);
    if (url !== BROWSER_ENTRY) {
      return loaded;
    }
    const version = readFileSync(new URL("../package.json", url), "utf8");
    const source = readFileSync(new URL(url), "utf8");
    if (
      !version.includes(VERSION_FIELD) ||
      source.split(RPC_OPTIONS).length !== 2
    ) {
      throw new Error(
        `Review the @vitest/browser ${VERSION} file deadline patch before upgrading`,
      );
    }
    return {
      ...loaded,
      source: `import { withBrowserFileDeadline } from ${JSON.stringify(DEADLINE_MODULE)};\n${source.replace(RPC_OPTIONS, PATCHED_RPC_OPTIONS)}`,
    };
  },
});
