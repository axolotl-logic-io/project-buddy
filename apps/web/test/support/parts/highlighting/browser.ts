// The token spans have no role. The test observes when the highlighter inserts them.
// Plain code shows each line whole. Highlighting splits a line into its
// tokens, so a line with a second token means the highlighting has landed.
function isHighlighted(container: HTMLElement): boolean {
  return container.querySelector("code > span > span + span") !== null;
}

function codeColors(root: ParentNode): number {
  // The tokens are unnamed spans whose color is the result under test.
  return new Set(
    Array.from(
      root.querySelectorAll("code span"),
      (span) => getComputedStyle(span).color,
    ),
  ).size;
}

export { codeColors, isHighlighted };
