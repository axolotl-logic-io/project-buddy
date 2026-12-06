// Zotero Collection lists for a server, system or acceptance test: a Zotero
// account of the test's own in the run's fake Zotero (fake-zotero.ts),
// connected through the OAuth flow the site uses, and a quest with a list
// imported from one of its collections, made through the site's stores.
import type { User } from "@/accounts/users-store.ts";
import { readZoteroOrigins } from "@/env.ts";
import type { QuestId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { QUEST_NAME } from "@/quests/quest-name.ts";
import { createQuest } from "@/quests/store.ts";
import {
  beginZoteroConnection,
  finishZoteroConnection,
} from "@/zotero/zotero-connection.ts";
import { readZoteroKey } from "@/zotero/zotero-connection-store.ts";
import { readZoteroList, type ZoteroList } from "@/zotero/zotero-list-store.ts";
import { importZoteroCollection } from "@/zotero/zotero-sync.ts";
import {
  addZoteroCollection,
  addZoteroItem,
  addZoteroUser,
  answerZoteroAuthorization,
  type FakeItemSeed,
} from "./fake-zotero-kit.ts";

const SITE = "http://localhost:3494";

// Where the fake Zotero listens (fake-zotero.ts).
const FAKE_ZOTERO_HOST = "http://127.0.0.1:";

// The run's fake Zotero, as ZOTERO_API_ORIGIN names it: the server tests'
// setup (vitest.server-setup.ts) sets it, and Playwright copies it from the
// fake's web server (playwright.config.ts). Seeding goes to the fake alone,
// never to zotero.org.
function fakeZoteroOrigin(): string {
  const { api } = readZoteroOrigins();
  if (!api.startsWith(FAKE_ZOTERO_HOST)) {
    throw new Error(`The fake Zotero didn't start; Zotero is at ${api}`);
  }
  return api;
}

// A Zotero account in the fake: its user ID and username.
interface ZoteroAccount {
  readonly zoteroUserId: string;
  readonly username: string;
}

async function zoteroAccount(): Promise<ZoteroAccount> {
  const username = `reader-${crypto.randomUUID()}`;
  return {
    zoteroUserId: await addZoteroUser(fakeZoteroOrigin(), username),
    username,
  };
}

// Connects the user's Project Buddy account to the Zotero account through
// OAuth, as Connect Zotero and accepting on Zotero's page do, with
// permission to change the library when write is true. The API key the
// site saved.
async function connectZotero(
  user: User,
  account: ZoteroAccount,
  write: boolean,
): Promise<string> {
  const started = await beginZoteroConnection(user.id, {
    origin: SITE,
    returnTo: "/quests",
    write,
  });
  if (started.kind !== "authorize") {
    throw new Error(`Connecting Zotero answered ${started.kind}`);
  }
  const back = await answerZoteroAuthorization(
    started.url,
    account.username,
    "accept",
  );
  const returned = await finishZoteroConnection(user.id, {
    token: back.searchParams.get("oauth_token") ?? "",
    verifier: back.searchParams.get("oauth_verifier") ?? undefined,
  });
  if (!returned.includes("zotero=connected")) {
    throw new Error(`Connecting Zotero returned to ${returned}`);
  }
  const key = await readZoteroKey(user.id);
  if (key === undefined) {
    throw new Error("The Zotero connection was not saved");
  }
  return key.apiKey;
}

// The bib HTML of a book's MLA entry, with its title in italics.
function bookBib(author: string, title: string): string {
  return `${author}. <i>${title}</i>. Example Press, 2020.`;
}

// A connected owner's quest with a list imported from a new collection of
// these items, checkable through tag when one is given.
interface ZoteroQuest {
  readonly owner: User;
  readonly account: ZoteroAccount;
  readonly apiKey: string;
  readonly questId: QuestId;
  readonly collectionKey: string;
  readonly listId: ListId;
  readonly itemKeys: readonly string[];
}

async function zoteroQuest(
  owner: User,
  {
    items,
    tag,
    collection = "Reading",
    write = tag !== undefined,
    now,
  }: {
    readonly items: readonly Omit<FakeItemSeed, "collections">[];
    readonly tag?: string;
    readonly collection?: string;
    // Whether the owner lets Project Buddy change the library: by default,
    // when the list is checkable.
    readonly write?: boolean;
    readonly now?: () => Date;
  },
): Promise<ZoteroQuest> {
  const origin = fakeZoteroOrigin();
  const account = await zoteroAccount();
  const apiKey = await connectZotero(owner, account, write);
  const { id: questId } = await createQuest(
    owner.id,
    QUEST_NAME.parse("Thesis"),
  );
  const collectionKey = await addZoteroCollection(
    origin,
    account.zoteroUserId,
    collection,
  );
  const itemKeys = await Promise.all(
    items.map((item) =>
      addZoteroItem(origin, account.zoteroUserId, {
        ...item,
        collections: [collectionKey],
      }),
    ),
  );
  const imported = await importZoteroCollection(
    owner.id,
    questId,
    { collectionKey, checkmarkTag: tag },
    now,
  );
  const listId = LIST_ID.safeParse(imported).data;
  if (listId === undefined) {
    throw new Error(
      `Importing the collection answered ${JSON.stringify(imported)}`,
    );
  }
  return { owner, account, apiKey, questId, collectionKey, listId, itemKeys };
}

// The list as the user sees it, which must exist.
async function zoteroListOf(
  user: User,
  { questId, listId }: { readonly questId: QuestId; readonly listId: ListId },
): Promise<ZoteroList> {
  const zotero = await readZoteroList(user.id, questId, listId);
  if (zotero === undefined) {
    throw new Error("The Zotero Collection list is not open to the user");
  }
  return zotero;
}

export type { ZoteroAccount, ZoteroQuest };
export {
  bookBib,
  connectZotero,
  fakeZoteroOrigin,
  zoteroAccount,
  zoteroListOf,
  zoteroQuest,
};
