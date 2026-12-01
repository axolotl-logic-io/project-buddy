// The decorative dial markers have no roles. Compare how a marker is drawn: the paint, opacity and filter of it and each shape
// in it, so a lit marker differs from an unlit one however it is lit.
function drawing(marker: Element): string {
  return [marker, ...marker.querySelectorAll("*")]
    .map((part) => {
      const style = getComputedStyle(part);
      return [
        style.color,
        style.fill,
        style.stroke,
        style.opacity,
        style.filter,
      ].join(" ");
    })
    .join("|");
}

// How many of the dial's markers are drawn lit: like the first, which the
// arc has passed from the period's start. The dial marks each with
// data-passed (timer-dial.tsx).
function litMarkers(stage: Element): number {
  const markers = [...stage.querySelectorAll("[data-passed]")];
  const first = markers.at(0);
  if (first === undefined) {
    throw new Error("The dial has no markers marked data-passed");
  }
  const lit = drawing(first);
  return markers.filter((marker) => drawing(marker) === lit).length;
}

export { litMarkers };
