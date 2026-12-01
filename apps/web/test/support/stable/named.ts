import type { Page } from "@playwright/test";

const REGEXP_SYNTAX = /[.*+?^${}()|[\]\\]/gu;

type Role = Parameters<Page["getByRole"]>[0];
type RoleOptions = NonNullable<Parameters<Page["getByRole"]>[1]>;

// Use with either runner's getByRole. String names match the whole accessible
// name, including case. A regular expression can express a dynamic name.
function named(
  role: Role,
  name: string | RegExp,
  options: Omit<RoleOptions, "name" | "exact"> = {},
): [Role, RoleOptions] {
  return [role, { ...options, name, exact: true }];
}

// A literal, case-sensitive substring of an accessible name.
function containing(text: string): RegExp {
  return new RegExp(text.replaceAll(REGEXP_SYNTAX, "\\$&"), "u");
}

export { containing, named };
