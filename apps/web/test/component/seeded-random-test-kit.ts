// For component tests that draw on random numbers: a seeded source, so the
// numbers a failing test drew can be drawn again.
import { onTestFailed } from "vitest";

// Park and Miller's minimal standard generator: each state is the last one
// times MULTIPLIER, modulo the prime MODULUS. Every product stays below
// 2^53, so it is exact in a JavaScript number. Its seeds are 1 to MODULUS - 1.
const MODULUS = 2_147_483_647;
const MULTIPLIER = 48_271;

// The generator's numbers in [0, 1), which follow from seed.
function minimalStandard(seed: number): () => number {
  let state = seed;
  return (): number => {
    state = (state * MULTIPLIER) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
}

// A random source for the running test, in [0, 1) as Math.random's, drawn
// from seed, or from a fresh seed each run. If the test fails, each of its
// errors names the seed: pass that here to draw the same numbers again.
function seededRandom(
  seed: number = 1 + Math.floor(Math.random() * (MODULUS - 1)),
): () => number {
  onTestFailed(({ task }) => {
    for (const error of task.result?.errors ?? []) {
      error.message = `${error.message}\nRandom seed ${seed.toString(10)}: seededRandom(${seed.toString(10)}) draws the same numbers.`;
    }
  });
  return minimalStandard(seed);
}

export { seededRandom };
