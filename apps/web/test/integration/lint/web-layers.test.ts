import { describe, expect, test } from "vitest";
import { checkWebLayers } from "./lint-fixtures.ts";

describe("web module boundaries", () => {
  test("allows the route, action, and shared entry points at their intended boundaries", async ({
    signal,
  }) => {
    await expect(
      checkWebLayers(
        {
          "app/page.js": 'import "@/client/features/form.js";',
          "app/error.js": '"use client"; import "@/client/features/form.js";',
          "app/api/zotero/callback/route.ts":
            'import "@/server/writes/save.js";',
          "app/api/appearance/route.js":
            'import "@/server/writes/save.js"; export async function PUT() {}',
          "client/features/form.js":
            '"use client"; import "@/client/shared/form.js"; import { save } from "@/actions/save.js";',
          "client/shared/form.js": 'import "@/shared/contracts/fields.js";',
          "actions/save.js":
            '"use server"; import "@/actions/shared/session.js"; import "@/server/writes/save.js"; export async function save() {}',
          "actions/shared/session.js": 'import "@/shared/contracts/fields.js";',
          "server/writes/save.js": 'import "../shared/cookie.js";',
          "server/shared/cookie.js": 'import "next/headers";',
          "shared/contracts/fields.js": 'export const fields = ["name"];',
        },
        signal,
      ),
    ).resolves.toStrictEqual({});
  });

  test("rejects hidden imports and dependencies across shared and request boundaries", async ({
    signal,
  }) => {
    const diagnostics = await checkWebLayers(
      {
        "app/page.js":
          'import "@/server/reads/read.js"; import "@/server/infrastructure/db/client.js";',
        "app/extra.js": "export const extra = 0;",
        "client/features/form.js":
          '"use client"; export * from "@/client/shared/client-barrel.js"; import "@/actions/shared/session.js";',
        "client/shared/client-barrel.js":
          'export * from "../../server/infrastructure/db/client.js";',
        "server/reads/read.js": 'export * from "@/server/writes/save.js";',
        "client/features/type-import.ts":
          'import { save, type SaveState } from "@/actions/save-state.ts";',
        "actions/save-state.ts":
          '"use server"; export type SaveState = string; export async function save() {}',
        "actions/save.js":
          '"use server"; export { write } from "@/server/writes/save.js";',
        "actions/shared/session.js": 'import "../save.js";',
        "actions/queries.js":
          '"use server"; import "@/server/infrastructure/db/client.js";',
        "server/writes/save.js":
          'import "@/actions/save.js"; export async function write() {}',
        "server/views/preview.js": 'import "@/client/shared/helper.js";',
        "client/shared/helper.js": "export const helper = 0;",
        "shared/domain/model.js": 'export * from "../presentation/label.js";',
        "shared/presentation/label.js":
          'export const text = () => import("@/server/writes/save.js");',
        "shared/contracts/fields.js":
          "export const fields = (path) => import(path);",
        "server/infrastructure/db/client.js": "export const adapter = 0;",
        "server/reads/route.js": 'import "../../app/page.js";',
        "legacy/stray.js": "export const stray = 0;",
      },
      signal,
    );

    expect(diagnostics).toStrictEqual({
      "actions/queries.js": [expect.stringContaining("storage adapters")],
      "actions/save.js": [expect.stringContaining("Define the Server Action")],
      "actions/shared/session.js": [
        expect.stringContaining("cannot import the feature"),
      ],
      "app/extra.js": [expect.stringContaining("Move this implementation")],
      "app/page.js": [expect.stringContaining("storage adapters")],
      "client/features/form.js": [expect.stringContaining("private")],
      "client/features/type-import.ts": [
        expect.stringContaining("shared/contracts"),
      ],
      "client/shared/client-barrel.js": [
        expect.stringContaining("through a Server Action"),
      ],
      "legacy/stray.js": [expect.stringContaining("Move this module into")],
      "server/reads/read.js": [
        expect.stringContaining("cannot import server writes"),
      ],
      "server/reads/route.js": [
        expect.stringContaining("cannot import from app/"),
      ],
      "server/views/preview.js": [expect.stringContaining("private")],
      "server/writes/save.js": [
        expect.stringContaining("cannot import Server Actions"),
      ],
      "shared/contracts/fields.js": [expect.stringContaining("literal module")],
      "shared/domain/model.js": [
        expect.stringContaining("out of shared domain"),
      ],
      "shared/presentation/label.js": [
        expect.stringContaining("import only from shared/"),
      ],
    });
  });
});
