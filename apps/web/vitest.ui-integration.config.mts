import { defineConfig } from "vitest/config";
import config, { uiIntegrationProjects } from "./vitest.config.mts";

export default defineConfig({
  ...config,
  test: { ...config.test, projects: uiIntegrationProjects },
});
