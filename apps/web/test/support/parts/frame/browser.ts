// A framed box's corner ornaments are decorative and hidden from assistive
// technology, so they have no role or name to find them by.
function frameCorners(box: Element): {
  readonly corners: Element;
  readonly each: ReadonlyMap<string, Element>;
} {
  const corners = box.querySelector(":scope > [data-frame-corners]");
  if (corners === null) {
    throw new Error("The framed box has no corner ornaments");
  }
  const each = new Map(
    [...corners.querySelectorAll(":scope > [data-corner]")].map((corner) => [
      corner.getAttribute("data-corner") ?? "",
      corner,
    ]),
  );
  return { corners, each };
}

export { frameCorners };
