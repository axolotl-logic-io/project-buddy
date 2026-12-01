import type { Plugin, ViteDevServer } from "vite";
import { isTestRequest } from "./test-http.mts";

const NOT_FOUND = 404;

// Install ahead of Vitest's routes so a localhost probe cannot open its
// runner page or reach the test modules.
function browserServerGate(token: string): Plugin {
  return {
    name: "project-buddy-browser-server-gate",
    enforce: "pre",
    configureServer(server: ViteDevServer): void {
      server.middlewares.use((request, response, next) => {
        if (isTestRequest(request, token)) {
          next();
          return;
        }
        response.writeHead(NOT_FOUND).end();
      });
    },
  };
}

export { browserServerGate };
