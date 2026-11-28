import type { JSX } from "react";
import { expect, test, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ExperienceFeedback } from "@/components/experience/experience-feedback.tsx";
import { SignedInHeader } from "@/components/signed-in-header.tsx";
import { type Experience, experienceOf } from "@/experience/experience.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";
import {
  SIGNED_IN_USER,
  signInAs,
  signOut,
} from "../../auth/current-user-test-kit.ts";
import { readExperience } from "../../experience/experience-store-test-kit.ts";
import { NARROWEST_VIEWPORT, setViewport } from "../../viewports-test-kit.ts";

vi.mock(
  "@/auth/current-user.ts",
  () => import("../../auth/current-user-test-kit.ts"),
);
vi.mock(
  "@/experience/experience-store.ts",
  () => import("../../experience/experience-store-test-kit.ts"),
);
vi.mock("next/navigation", () => import("../router-test-kit.ts"));

const BEFORE = experienceOf({
  adding: 2,
  "checking-off": 0,
  "completing-quests": 0,
});
const AFTER = experienceOf({ ...BEFORE.counts, "checking-off": 1 });

async function frame(
  experience: Experience,
  route = "Tasks",
): Promise<JSX.Element> {
  readExperience.mockResolvedValueOnce(experience);
  const header = await SignedInHeader({ breadcrumbs: [{ label: route }] });
  return (
    <ExperienceFeedback>
      <div key={route}>{header}</div>
    </ExperienceFeedback>
  );
}

test("use_case_experience_feedback", {
  tags: ["discoverability"],
}, async () => {
  await commands.reduceMotion(false);
  signInAs(SIGNED_IN_USER);
  await setViewport(NARROWEST_VIEWPORT);
  const screen = await render(await frame(BEFORE));
  const status = page.getByRole("status", { name: EXPERIENCE_COPY.heading });
  expect(status.element()).toBeEmptyDOMElement();

  await screen.rerender(await frame(AFTER, "Quest overview"));
  const message = status.getByText("+3 experience");
  await expect.element(message).toBeInViewport({ ratio: 1 });
  const notice = status.element().firstElementChild;
  expect(notice).toBeInstanceOf(HTMLElement);
  expect(notice && getComputedStyle(notice).animationName).not.toBe("none");
  const header = page.getByRole("banner").element();
  expect(message.element().getBoundingClientRect().top).toBeGreaterThan(
    header.getBoundingClientRect().bottom,
  );

  await screen.rerender(await frame(BEFORE));
  expect(status.element()).toBeEmptyDOMElement();
});

test("shows a still gain with reduced motion and starts fresh after sign-out", {
  tags: ["visual-pointer"],
}, async () => {
  await commands.reduceMotion();
  signInAs(SIGNED_IN_USER);
  const screen = await render(await frame(BEFORE));
  await screen.rerender(await frame(AFTER));
  const status = page.getByRole("status", { name: EXPERIENCE_COPY.heading });
  await expect.element(status.getByText("+3 experience")).toBeVisible();
  const notice = status.element().firstElementChild;
  expect(notice && getComputedStyle(notice).animationName).toBe("none");

  signOut();
  await screen.rerender(
    <ExperienceFeedback>{await SignedInHeader()}</ExperienceFeedback>,
  );
  expect(status.element()).toBeEmptyDOMElement();
  signInAs(SIGNED_IN_USER);
  await screen.rerender(await frame(AFTER));
  expect(status.element()).toBeEmptyDOMElement();
});
