import type { JSX, ReactNode } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { CopyWithTime } from "@/components/copy-with-time.tsx";
import { ForgottenRiteActions } from "@/components/forgotten-rite-actions.tsx";
import { RiteEditor } from "@/components/rite-editor.tsx";
import {
  PlaceholderLegend,
  RiteSeal,
  RiteText,
} from "@/components/rite-text.tsx";
import { TIME_SLOT } from "@/components/time-format.ts";
import { Button } from "@/components/ui/button.tsx";
import { PageNotFound } from "@/components/ui/page-not-found.tsx";
import {
  PageWorkspace,
  WorkspaceContent,
} from "@/components/ui/page-workspace.tsx";
import { SectionLabel } from "@/components/ui/section-label.tsx";
import type { Rite } from "@/rites/rite.ts";
import { changeRiteAction, copyRiteAction } from "@/rites/rite-actions.ts";
import { readRite } from "@/rites/rite-store.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";

function endingOf(rite: Rite): "loop" | "conclude" {
  if (rite.loop) {
    return "loop";
  }
  return "conclude";
}

// The rite's replies, numbered when it gives them in order and bulleted
// when it picks them at random.
function ReplyList({ rite }: { readonly rite: Rite }): JSX.Element {
  // A reply can appear more than once, so each key counts its copies.
  const copies = new Map<string, number>();
  let List: "ul" | "ol" = "ul";
  if (rite.order === "ordered") {
    List = "ol";
  }
  const items = rite.replies.map((reply, index) => {
    let marker: string | number = "•";
    if (List === "ol") {
      marker = index + 1;
    }
    const copy = (copies.get(reply) ?? 0) + 1;
    copies.set(reply, copy);
    return (
      <li
        className="wrap-anywhere flex gap-3 whitespace-pre-wrap border-line/40 border-b px-3 py-2.5 last:border-b-0"
        key={`${copy}:${reply}`}
      >
        <span
          className="min-w-5 shrink-0 font-bold font-heading text-muted tabular-nums"
          aria-hidden="true"
        >
          {marker}
        </span>
        <RiteText text={reply} />
      </li>
    );
  });
  return (
    <List
      className="flex min-w-0 flex-col rounded-control border border-line bg-field"
      role="list"
    >
      {items}
    </List>
  );
}

// What the rite is to the user, and what the header says beside it.
function RiteFacts({ rite }: { readonly rite: Rite }): JSX.Element {
  let label: string = GRIMOIRE_COPY.sources[rite.source];
  let detail: ReactNode = GRIMOIRE_COPY.readOnly;
  if (rite.forgottenAt !== undefined) {
    label = GRIMOIRE_COPY.sources.forgotten;
    detail = (
      <CopyWithTime
        dateTime={rite.forgottenAt}
        detail="day"
        text={GRIMOIRE_COPY.forgottenOn(TIME_SLOT)}
      />
    );
  } else if (rite.source === "own" && rite.updatedAt !== undefined) {
    detail = (
      <CopyWithTime
        dateTime={rite.updatedAt}
        detail="day"
        text={GRIMOIRE_COPY.editedOn(TIME_SLOT)}
      />
    );
  }
  return (
    <div className="flex min-w-0 grow basis-36 flex-col gap-0.5">
      <SectionLabel as="p">{label}</SectionLabel>
      <p className="text-finder-meta text-muted [&>span+span]:before:mx-1.5 [&>span+span]:before:content-note-separator">
        <span>{GRIMOIRE_COPY.replyCount(rite.replies.length)}</span>
        <span>{GRIMOIRE_COPY.orders[rite.order]}</span>
        <span>{GRIMOIRE_COPY.endingFacts[endingOf(rite)]}</span>
        <span>{detail}</span>
      </p>
    </div>
  );
}

// Make a copy for a rite the user may perform, and Forget for one of
// their own; Restore and Delete forever once it is forgotten.
function RiteActions({ rite }: { readonly rite: Rite }): JSX.Element {
  if (rite.forgottenAt !== undefined) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ForgottenRiteActions id={rite.id} name={rite.name} />
      </div>
    );
  }
  let copyVariant: "primary" | "secondary" = "primary";
  if (rite.source === "own") {
    copyVariant = "secondary";
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={copyRiteAction}>
        <input name="id" type="hidden" value={rite.id} />
        <Button type="submit" variant={copyVariant}>
          {GRIMOIRE_COPY.copy}
        </Button>
      </form>
      {rite.source === "own" && (
        <form action={changeRiteAction}>
          <input name="id" type="hidden" value={rite.id} />
          <Button
            name="change"
            type="submit"
            value="forget"
            variant="quiet-danger"
          >
            {GRIMOIRE_COPY.forget}
          </Button>
        </form>
      )}
    </div>
  );
}

const READ_ONLY_MESSAGE =
  "wrap-anywhere border-header-gold border-s-3 py-1 ps-3 whitespace-pre-wrap";

// A rite the user may not change: a built-in one, or one they forgot.
function ReadOnlyRite({ rite }: { readonly rite: Rite }): JSX.Element {
  return (
    <>
      <section className="flex min-w-0 flex-col gap-2">
        <SectionLabel as="h2">{GRIMOIRE_COPY.firstMessage}</SectionLabel>
        <p className={READ_ONLY_MESSAGE}>
          <RiteText text={rite.firstMessage} />
        </p>
      </section>
      <section className="flex min-w-0 flex-col gap-2">
        <SectionLabel as="h2">{GRIMOIRE_COPY.replies}</SectionLabel>
        <ReplyList rite={rite} />
      </section>
      {!rite.loop && (
        <section className="flex min-w-0 flex-col gap-2">
          <SectionLabel as="h2">{GRIMOIRE_COPY.finalReply}</SectionLabel>
          <p className={READ_ONLY_MESSAGE}>
            <RiteText text={rite.finalReply} />
          </p>
        </section>
      )}
      <PlaceholderLegend />
    </>
  );
}

// A rite: its seal, what it is and its actions, then the user's own
// active rite to edit, or any other to read. Its name is the trail band's.
// A user who hasn't turned on Rites finds none.
async function RitePage({
  params,
}: PageProps<"/grimoire/[riteId]">): Promise<JSX.Element> {
  const [user, { riteId }] = await Promise.all([requireUser(), params]);
  if (!user.ritesEnabled) {
    return <PageNotFound message={PROBLEMS_COPY.pageNotFound} />;
  }
  if (riteId === "new") {
    return (
      <PageWorkspace>
        <WorkspaceContent>
          <RiteEditor viewer={user.id} />
        </WorkspaceContent>
      </PageWorkspace>
    );
  }
  const rite = await readRite(user.id, riteId, true);
  if (rite === undefined) {
    return <PageNotFound message={PROBLEMS_COPY.pageNotFound} />;
  }
  let body = <ReadOnlyRite rite={rite} />;
  if (rite.source === "own" && rite.forgottenAt === undefined) {
    body = <RiteEditor rite={rite} viewer={user.id} />;
  }
  return (
    <PageWorkspace>
      <WorkspaceContent>
        <header className="flex flex-wrap items-center gap-x-3.5 gap-y-3 border-line/50 border-b pb-4">
          <RiteSeal rite={rite} />
          <RiteFacts rite={rite} />
          <RiteActions rite={rite} />
        </header>
        {body}
      </WorkspaceContent>
    </PageWorkspace>
  );
}

export default RitePage;
