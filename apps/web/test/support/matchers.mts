import { expect } from "vitest";

// The matcher shape Vitest consumes when comparing a nested value. Its
// factories return an untyped value, so validate that shape here.
interface AsymmetricMatcher {
  readonly asymmetricMatch: (received: unknown) => boolean;
}

function isMatcher(value: unknown): value is AsymmetricMatcher {
  return (
    typeof value === "object" &&
    value !== null &&
    "asymmetricMatch" in value &&
    typeof value.asymmetricMatch === "function"
  );
}

function matcher(value: unknown): AsymmetricMatcher {
  if (!isMatcher(value)) {
    throw new TypeError("Vitest did not return an asymmetric matcher");
  }
  return value;
}

const matching = {
  any: (type: unknown): AsymmetricMatcher => matcher(expect.any(type)),
  arrayContaining: (items: unknown[]): AsymmetricMatcher =>
    matcher(expect.arrayContaining(items)),
  objectContaining: (shape: Record<string, unknown>): AsymmetricMatcher =>
    matcher(expect.objectContaining(shape)),
  stringContaining: (text: string): AsymmetricMatcher =>
    matcher(expect.stringContaining(text)),
  stringMatching: (pattern: string | RegExp): AsymmetricMatcher =>
    matcher(expect.stringMatching(pattern)),
  not: {
    arrayContaining: (items: unknown[]): AsymmetricMatcher =>
      matcher(expect.not.arrayContaining(items)),
  },
};

export { matching };
