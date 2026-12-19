import { beforeEach } from "vitest";

// Vitest shows each test file's page in an iframe on its own runner page.
// As an inline box, the iframe leaves a few pixels below it, so the runner
// page is that much taller than the window. A test's scrollIntoView() or
// focus() then scrolls the runner page too, and the offset lasts into later
// tests and files, pushing what is pinned to the top of the window above it
// by those pixels (#624). As a block, the iframe fills the runner page
// exactly, which then can't scroll.
const RUNNER_STYLE_ID = "vitest-tester-frame-fills-page";
function keepRunnerPageStill(): void {
  const runner = window.parent.document;
  if (
    runner === document ||
    runner.querySelector(`#${RUNNER_STYLE_ID}`) !== null
  ) {
    return;
  }
  const style = runner.createElement("style");
  style.id = RUNNER_STYLE_ID;
  style.textContent = "iframe[data-vitest] { display: block; }";
  runner.head.append(style);
}

// A user's keys and focus go to the page they are using, but a test file's
// page opens in an iframe that its runner page holds focus outside of. In
// Firefox, a script's first focus() in that page then moves focus only as
// far as the iframe, so the element stays unfocused and keys meant for it
// do nothing (#1466). Each test starts with its page focused, as the site's
// window is when someone uses it.
function focusTestPage(): void {
  if (!document.hasFocus()) {
    window.focus();
  }
}

beforeEach(() => {
  keepRunnerPageStill();
  focusTestPage();
});
