// The pinned-version check the local database scripts and the test setup
// make on each connection, against the Compose files' own versions.
import { describe, expect, it as test } from "vitest";
import {
  type DatabaseRole,
  localDatabase,
} from "../../../../scripts/db/database-names.ts";
import {
  databaseServers,
  pinnedVersionProblem,
} from "../../../../scripts/db/servers.ts";

const STAND_IN_VERSION = "17.12";
const ROLES: readonly DatabaseRole[] = ["dev", "server", "system"];

describe("the pinned server version check", () => {
  test("refuses a test server that reports another version than its image's", () => {
    const { url } = localDatabase("server");
    const problem = pinnedVersionProblem(url, STAND_IN_VERSION);
    const testServer = databaseServers().find(
      ({ composeFile }) => composeFile === "compose.test-db.yml",
    );

    expect(problem).toContain(`127.0.0.1:${new URL(url).port}`);
    expect(problem).toContain(`PostgreSQL ${STAND_IN_VERSION}`);
    expect(problem).toContain(`runs ${testServer?.version ?? "(unknown)"}`);
    expect(problem).toContain("mise run doctor");
  });

  test("refuses a development server of another version too", () => {
    const { url } = localDatabase("dev");

    expect(pinnedVersionProblem(url, STAND_IN_VERSION)).toContain(
      "development database server",
    );
  });

  test("accepts each Compose server at its image's version", () => {
    expect.hasAssertions();

    for (const role of ROLES) {
      const { url } = localDatabase(role);
      const port = Number(new URL(url).port);
      const server = databaseServers().find((each) => each.port === port);

      expect(server).toBeDefined();
      expect(pinnedVersionProblem(url, server?.version ?? "")).toBeUndefined();
    }
  });

  test("leaves a server on another port alone", () => {
    expect(
      pinnedVersionProblem("postgres://127.0.0.1:6543/elsewhere", "16.4"),
    ).toBeUndefined();
  });
});
