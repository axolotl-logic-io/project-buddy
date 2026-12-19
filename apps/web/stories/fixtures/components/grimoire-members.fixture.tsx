import type { JSX } from "react";
import { GrimoireMembers } from "@/client/features/grimoires/grimoire-members.tsx";
import { GrimoireSidePanel } from "@/client/features/grimoires/grimoire-side-panel.tsx";
import { PendingGrimoires } from "@/client/features/grimoires/pending-grimoires.tsx";
import type {
  AnswerInvitation,
  GrimoirePeople,
  PendingGrimoire,
} from "@/shared/contracts/grimoires/membership.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import {
  grimoireIdFixture,
  userIdFixture,
} from "../../../test/support/id-fixtures.ts";

const MEMBERS_PANEL_LABELS = {
  label: "Members panel",
  expand: "Open Members panel",
  collapse: "Close Members panel",
};

const OWNER = { id: userIdFixture(), displayName: "Morgan" };

const MEMBER = { id: userIdFixture(), displayName: "Rae" };

const INVITEE = {
  id: userIdFixture(),
  displayName: "a-very-long-address-for-a-phone@example.test",
};

const PEOPLE: GrimoirePeople = {
  owner: OWNER,
  members: [{ ...MEMBER, joinedAt: new Date("2026-11-01T10:00:00Z") }],
  invited: [{ ...INVITEE, invitedAt: new Date("2026-11-02T10:00:00Z") }],
};

const GRIMOIRE_ID = grimoireIdFixture();
function grimoireSidePanelFixture({
  members,
  viewer,
}: {
  readonly members: (viewer?: UserId) => JSX.Element;
  readonly viewer: UserId;
}): JSX.Element {
  return (
    <GrimoireSidePanel labels={MEMBERS_PANEL_LABELS} panel={members(viewer)} />
  );
}

function grimoireMembersFixture({
  viewer,
}: {
  readonly viewer: UserId;
}): JSX.Element {
  return (
    <GrimoireMembers
      viewer={viewer}
      people={PEOPLE}
      quest={{ id: GRIMOIRE_ID, name: "Fox quest" }}
      back={`/grimoires/${GRIMOIRE_ID}`}
    />
  );
}

function pendingGrimoiresFixture({
  answer,
  quests,
}: {
  readonly answer: AnswerInvitation;
  readonly quests: readonly PendingGrimoire[];
}): JSX.Element {
  return <PendingGrimoires answer={answer} quests={quests} />;
}

export {
  GRIMOIRE_ID,
  grimoireMembersFixture,
  grimoireSidePanelFixture,
  INVITEE,
  MEMBER,
  MEMBERS_PANEL_LABELS,
  OWNER,
  pendingGrimoiresFixture,
};
