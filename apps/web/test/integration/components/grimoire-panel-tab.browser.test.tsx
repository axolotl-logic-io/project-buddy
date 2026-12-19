import { describe, expect, test, vi } from "vitest";
import { renderHook } from "vitest-browser-react";
import {
  selectGrimoirePanelTab,
  useGrimoirePanelTab,
} from "@/client/features/grimoires/grimoire-panel-tab.ts";

const KEY = "grimoire-panel-tab";

describe("grimoire panel tab preference", () => {
  test("the grimoire panel responds to a tab choice from another browser tab", async () => {
    try {
      const { act, result } = await renderHook(useGrimoirePanelTab);

      expect(result.current).toBe("essay");

      await act(() => {
        localStorage.setItem(KEY, "timer");
        globalThis.dispatchEvent(new StorageEvent("storage", { key: KEY }));
      });

      expect(result.current).toBe("timer");
    } finally {
      localStorage.removeItem(KEY);
    }
  });

  test("the grimoire panel keeps the last choice if storage reads become blocked", async () => {
    try {
      const { act, result } = await renderHook(useGrimoirePanelTab);
      await act(() => {
        selectGrimoirePanelTab("timer");
      });

      expect(result.current).toBe("timer");

      const read = vi
        .spyOn(Storage.prototype, "getItem")
        .mockImplementation(() => {
          throw new DOMException("Storage blocked", "SecurityError");
        });
      try {
        await act(() => {
          globalThis.dispatchEvent(new StorageEvent("storage", { key: KEY }));
        });

        expect(result.current).toBe("timer");
      } finally {
        read.mockRestore();
      }
    } finally {
      localStorage.removeItem(KEY);
    }
  });
});
