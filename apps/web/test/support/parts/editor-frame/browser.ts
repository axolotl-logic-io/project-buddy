// The workspace slot is an unnamed layout box.
// The editor's frame: what EditorFrame draws in the workspace's slot,
// found as the part of the slot that holds `inside`, so ornament beside it
// doesn't matter.
function editorFrame(inside: Element): Element {
  const slot = document.querySelector("[data-slot]");
  const frame = [...(slot?.children ?? [])].find((child) =>
    child.contains(inside),
  );
  if (frame === undefined) {
    throw new Error("The editor's frame isn't in the workspace's slot");
  }
  return frame;
}

export { editorFrame };
