import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { describe, expect, test } from "vitest";
import config from "../../next.config.ts";

describe("Next.js development config", () => {
  test("keeps agent rules and upgrade reminders off", () => {
    const development = config(PHASE_DEVELOPMENT_SERVER);

    expect(development).toMatchObject({
      agentRules: false,
      experimental: { agentUpgrade: false },
    });
  });
});
