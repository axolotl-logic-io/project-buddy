import { describe, expect, test, vi } from "vitest";
import { renderHook } from "vitest-browser-react";
import {
  selectQuestPanelTab,
  useQuestPanelTab,
} from "@/components/quest-panel-tab.ts";

const KEY = "quest-panel-tab";

describe("quest panel tab preference", () => {
  test("the quest panel responds to a tab choice from another browser tab", async () => {
    localStorage.setItem(KEY, "fight");
    try {
      const { act, result } = await renderHook(() => useQuestPanelTab(false));

      expect(result.current).toBe("quest");

      await act(() => {
        localStorage.setItem(KEY, "timer");
        globalThis.dispatchEvent(new StorageEvent("storage", { key: KEY }));
      });

      expect(result.current).toBe("timer");
    } finally {
      localStorage.removeItem(KEY);
    }
  });

  test("the quest panel keeps the last choice if storage reads become blocked", async () => {
    try {
      const { act, result } = await renderHook(() => useQuestPanelTab(false));
      await act(() => {
        selectQuestPanelTab("timer");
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
