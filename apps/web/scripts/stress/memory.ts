const LANES = [
  "repository",
  "scripts",
  "server",
  "ui-integration",
  "system",
  "acceptance",
  "built-site",
  "migration-upgrade",
] as const;
type Lane = (typeof LANES)[number];
type Browser = "chromium" | "webkit" | "firefox";

interface Load {
  readonly lane: Lane;
  readonly browser?: Browser | undefined;
  readonly concurrency: number;
  readonly memory?: string | undefined;
}
type Peaks = { readonly both: number } & Partial<Record<Browser, number>>;

const BYTES_PER_MIB = 1_048_576;
const MIB_PER_GIB = 1024;
// Docker's memory the runner leaves to Docker itself by default.
const RESERVED_MIB = 1024;
const SIZE =
  /^(?<magnitude>(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?) ?(?<suffix>b|[kmgpt](?:i?b)?)?$/iu;
const UNIT_BYTES = {
  b: 1,
  k: 1024,
  m: BYTES_PER_MIB,
  g: BYTES_PER_MIB * MIB_PER_GIB,
  t: BYTES_PER_MIB ** 2,
  p: BYTES_PER_MIB ** 2 * MIB_PER_GIB,
} as const;

// Single-copy runner peaks from the Dec 1 baseline and Dec 2 flake sweeps,
// in MiB. These include shared setup and reclaimable page cache, so adding
// them per copy is conservative. Clean measurements at the cgroup cap
// (browser and system WebKit) use the configured cap, 6812 MiB, because
// memory.peak can briefly overshoot it. Browser Chromium uses the measured
// both-browser baseline since the full Chromium-only sweep used two copies.
// For both browsers, use the higher of the combined and per-browser peaks.
const BUILT_SITE_PEAK: Peaks = { both: 6812, chromium: 6781, webkit: 6812 };
const PEAK_MIB: Record<Lane, Peaks> = {
  repository: { both: 3917 },
  scripts: { both: 3917 },
  server: { both: 3646 },
  "ui-integration": { both: 6812, chromium: 6523, webkit: 6812 },
  system: BUILT_SITE_PEAK,
  acceptance: BUILT_SITE_PEAK,
  "built-site": BUILT_SITE_PEAK,
  "migration-upgrade": { both: 3631 },
};

function memoryBytes(size: string): number {
  const match = SIZE.exec(size);
  const { magnitude, suffix = "b" } = match?.groups ?? {};
  const unit = suffix.toLowerCase().slice(0, 1);
  for (const [name, bytes] of Object.entries(UNIT_BYTES)) {
    if (name === unit) {
      const limit = Math.floor(Number(magnitude) * bytes);
      if (Number.isSafeInteger(limit) && limit > 0) {
        return limit;
      }
    }
  }
  throw new Error(
    `Invalid runner memory limit "${size}". Use a positive size such as 6g.`,
  );
}

function runnerMemory(
  machineBytes: number,
  { lane, browser, concurrency, memory: requested }: Load,
): string {
  const defaultMiB = Math.max(
    0,
    Math.floor(machineBytes / BYTES_PER_MIB) - RESERVED_MIB,
  );
  let limitBytes = defaultMiB * BYTES_PER_MIB;
  if (requested !== undefined) {
    limitBytes = Math.min(memoryBytes(requested), machineBytes);
  }
  const measured = PEAK_MIB[lane];
  const peakMiB = measured[browser ?? "both"] ?? measured.both;
  const budgetMiB = limitBytes / BYTES_PER_MIB;
  const safe = Math.floor(budgetMiB / peakMiB);
  if (concurrency > safe) {
    const selection = [lane, browser].filter(Boolean).join("/");
    throw new Error(
      `--concurrency ${concurrency} for ${selection} needs an estimated ${peakMiB * concurrency} MiB (${peakMiB} MiB per copy). The runner's memory limit is ${Math.floor(budgetMiB)} MiB. Largest safe concurrency: ${safe}.`,
    );
  }
  return requested ?? `${defaultMiB}m`;
}

export { BYTES_PER_MIB, LANES, MIB_PER_GIB, runnerMemory };
