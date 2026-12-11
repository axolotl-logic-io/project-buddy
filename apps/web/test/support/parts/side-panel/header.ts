// The hit area spans the header even when it has no visible title to locate.
const PANEL_HEADER = "[data-side-panel-heading-target]";

function toggleColors(toggle: Element): {
  readonly backgroundColor: string;
  readonly color: string;
} {
  const { backgroundColor, color } = getComputedStyle(toggle);
  return { backgroundColor, color };
}

export { PANEL_HEADER, toggleColors };
