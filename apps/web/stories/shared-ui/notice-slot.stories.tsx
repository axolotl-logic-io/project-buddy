/** @module-tag feedback-recovery */
/** @module-tag feedback-recovery */
import type { JSX } from "react";
import { NoticeSlot } from "@/client/shared/ui/notice-slot.tsx";
import preview from "../../.storybook/preview.tsx";
import {
  checkDismissingFeedback,
  checkReplacingForm,
} from "../../test/storybook/shared-ui/notice-slot.play.ts";
import { FOLLOWING_CONTENT } from "./notice-slot.fixture.ts";
import { TallyNotice } from "./notice-slot-example.tsx";

const meta = preview.meta({
  title: "Shared UI/Notice Slot",
  component: NoticeSlot,
  tags: ["autodocs"],
});

// These stories exercise use_case_content_stays_still when feedback changes.

export const ReplacingForm = meta.story({
  render: (): JSX.Element => (
    <TallyNotice initial="form" followingContent={FOLLOWING_CONTENT} />
  ),
  play: checkReplacingForm,
});

export const DismissingFeedback = meta.story({
  render: (): JSX.Element => (
    <TallyNotice initial="saved" followingContent={FOLLOWING_CONTENT} />
  ),
  play: checkDismissingFeedback,
});
