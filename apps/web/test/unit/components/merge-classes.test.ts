import { describe, expect, test } from "vitest";
import { mergeClasses } from "@/shared/presentation/ui/merge-classes.ts";

describe("class merging", () => {
  test("caller utilities replace conflicting theme utilities", () => {
    expect(
      mergeClasses(
        "rounded-box p-3.5 text-section-heading text-foreground shadow-control",
        "rounded-none p-0 text-sm shadow-raised",
      ),
    ).toBe("text-foreground rounded-none p-0 text-sm shadow-raised");
  });
});
