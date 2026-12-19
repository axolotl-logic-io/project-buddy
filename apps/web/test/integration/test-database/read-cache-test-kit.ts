// next/cache in server tests, which run no Next server: Next's own cacheTag
// and cacheLife throw outside a "use cache" scope, and its revalidateTag
// outside a request. These record instead, so a test can check that a write
// expires a tag another user's read keeps (src/server/infrastructure/db/read-cache.ts). The
// setup file (vitest.server-setup.ts) serves them as next/cache. Nothing is
// kept: every read in a server test reads the database.

// What cacheLife takes: a named profile or its own lifetimes, in seconds.
type CacheLifeProfile =
  | string
  | {
      readonly stale?: number;
      readonly revalidate?: number;
      readonly expire?: number;
    };

interface ReadCacheRecords {
  readonly kept: string[];
  readonly expired: string[];
  readonly lifetimes: CacheLifeProfile[];
}

function createReadCacheRecords(): ReadCacheRecords {
  return { kept: [], expired: [], lifetimes: [] };
}

let records: ReadCacheRecords | undefined;

function beginReadCacheTest(): void {
  records = createReadCacheRecords();
}

function endReadCacheTest(): void {
  records = undefined;
}

function readCacheRecords(): ReadCacheRecords {
  if (records === undefined) {
    throw new Error("Cache records are only available during a server test");
  }
  return records;
}

function cacheTag(...tags: string[]): void {
  readCacheRecords().kept.push(...tags);
}

function cacheLife(profile: CacheLifeProfile): void {
  readCacheRecords().lifetimes.push(profile);
}

function revalidateTag(tag: string): undefined {
  readCacheRecords().expired.push(tag);
}

// The tags a read keeps, those of any read it makes included.
async function tagsKeptBy(
  read: () => Promise<unknown>,
): Promise<ReadonlySet<string>> {
  const { kept } = readCacheRecords();
  kept.length = 0;
  await read();
  return new Set(kept.splice(0));
}

// The tags a write expires.
async function tagsExpiredBy(
  write: () => Promise<unknown>,
): Promise<ReadonlySet<string>> {
  const { expired } = readCacheRecords();
  expired.length = 0;
  await write();
  return new Set(expired.splice(0));
}

// Whether the write expires the read, as Next would: they share a tag. The
// read runs first, before the write changes what it finds.
async function writeExpiresRead(
  read: () => Promise<unknown>,
  write: () => Promise<unknown>,
): Promise<boolean> {
  const readTags = await tagsKeptBy(read);
  const writeTags = await tagsExpiredBy(write);
  return [...writeTags].some((tag) => readTags.has(tag));
}

// The lifetimes a read keeps itself, and the reads it makes, for.
async function lifetimesOf(
  read: () => Promise<unknown>,
): Promise<readonly CacheLifeProfile[]> {
  const { lifetimes } = readCacheRecords();
  lifetimes.length = 0;
  await read();
  return lifetimes.splice(0);
}

export type { CacheLifeProfile };
export {
  beginReadCacheTest,
  cacheLife,
  cacheTag,
  endReadCacheTest,
  lifetimesOf,
  revalidateTag,
  tagsExpiredBy,
  tagsKeptBy,
  writeExpiresRead,
};
