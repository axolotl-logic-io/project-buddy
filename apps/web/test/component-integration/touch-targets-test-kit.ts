import {
  boxOfNow,
  MINIMUM_TARGET_PX,
  nextRenderingUpdate,
  settled,
} from "../support/stable/browser.ts";

// The size of every control a page shows, by WCAG 2.2's 2.5.8 (Target Size
// (Minimum)), and how wide the page is laid out, by 1.4.10 (Reflow).
// The measurements are taken in the document the test runs in.

// Every element a user can touch to do something.
const CONTROLS = "a[href], button, input, select, textarea, summary";

// A control and its size, as a failure lists it.
interface MeasuredTarget {
  readonly control: string;
  readonly width: number;
  readonly height: number;
}

// Runs in the browser: the controls that are
// targets. Left out are those WCAG 2.5.8 exempts or that are not targets:
// - The inline exception: a link in a sentence, where the line of text sets
//   its size. A link is an <a>, or a button Streamdown renders for a link in
//   a reply (data-streamdown="link"). It is in a sentence when it is laid
//   out inline and its nearest block ancestor is a paragraph, a list item or
//   a table cell with other text in it, as in a reply's "Read more in [the
//   manual]." or a link inside <strong>.
// - Disabled controls, such as a task list's read-only checkboxes, are not
//   targets: touching them does nothing.
// - Hidden inputs that mirror a picker value for form submission have no
//   user interaction.
function touchTargets(controls: Element[]): Element[] {
  function isInline(element: Element): boolean {
    const { display } = getComputedStyle(element);
    return display.startsWith("inline") || display === "contents";
  }

  function blockAncestor(element: Element): Element | null {
    const parent = element.parentElement;
    if (parent === null || !isInline(parent)) {
      return parent;
    }
    return blockAncestor(parent);
  }

  function isLink(control: Element): boolean {
    return (
      control.tagName === "A" ||
      control.getAttribute("data-streamdown") === "link"
    );
  }

  function inSentence(control: Element): boolean {
    const block = blockAncestor(control);
    return (
      isLink(control) &&
      isInline(control) &&
      block?.matches("p, li, td") === true &&
      block.textContent.trim() !== control.textContent.trim()
    );
  }

  function isTarget(control: Element): boolean {
    return (
      control.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      }) &&
      !control.matches(":disabled") &&
      !(
        control.getAttribute("aria-hidden") === "true" &&
        control.getAttribute("tabindex") === "-1"
      ) &&
      !inSentence(control)
    );
  }

  return controls.filter(isTarget);
}

// Runs in the browser: the size of each touch target.
// Streamdown code blocks use `content-visibility: auto`. Bring a control
// whose layout the browser has deferred into view before measuring it.
function measureEach(controls: readonly Element[]): Promise<MeasuredTarget[]> {
  // The control's name, roughly as a screen reader finds it.
  function readTarget(control: Element): MeasuredTarget {
    const name =
      control.getAttribute("aria-label") ??
      control.getAttribute("title") ??
      control.textContent.trim();
    const { width, height } = boxOfNow(control);
    return {
      control: `${control.tagName.toLowerCase()} "${name}"`,
      width,
      height,
    };
  }

  const targets: MeasuredTarget[] = [];
  function measureFrom(
    remaining: readonly Element[],
  ): Promise<MeasuredTarget[]> {
    for (const [index, control] of remaining.entries()) {
      if (!control.checkVisibility({ contentVisibilityAuto: true })) {
        control.scrollIntoView({ block: "center" });
        // Read this target before scrolling can move it out of view again.
        return nextRenderingUpdate().then(() => {
          targets.push(readTarget(control));
          return measureFrom(remaining.slice(index + 1));
        });
      }
      targets.push(readTarget(control));
    }
    return Promise.resolve(targets);
  }
  return measureFrom(controls);
}

// Every target in the document and its size.
async function measureTargets(): Promise<MeasuredTarget[]> {
  await settled();
  const controls = [...document.querySelectorAll(CONTROLS)];
  return await measureEach(touchTargets(controls));
}

// How wide the page is laid out: wider than the viewport means it scrolls
// sideways.
function pageScrollWidth(): number {
  return document.documentElement.scrollWidth;
}

// The targets smaller than the minimum either way.
function smallTargets(
  targets: readonly MeasuredTarget[],
): readonly MeasuredTarget[] {
  return targets.filter(
    ({ width, height }) =>
      width < MINIMUM_TARGET_PX || height < MINIMUM_TARGET_PX,
  );
}

export type { MeasuredTarget };
export { measureTargets, pageScrollWidth, smallTargets };
