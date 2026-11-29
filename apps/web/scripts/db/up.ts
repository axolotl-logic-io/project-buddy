// `mise run //apps/web:db:up`: starts the development and test database
// servers from their Compose files and waits until both are healthy. A
// server whose port something else holds, or that won't start, fails the
// task with the reason and what to do.
import process from "node:process";
import { reportFailure } from "../development/steps.ts";
import { databaseServers, startServer } from "./servers.ts";

if (process.argv.length > 2) {
  reportFailure(new Error("Usage: mise run //apps/web:db:up"));
} else {
  try {
    for (const server of databaseServers()) {
      startServer(server);
    }
  } catch (error) {
    reportFailure(error);
  }
}
