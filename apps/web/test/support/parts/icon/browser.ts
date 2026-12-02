function decorativeIcon(button: Element): SVGSVGElement | null {
  // The decorative icon is hidden from the accessibility tree.
  return button.querySelector("svg");
}

export { decorativeIcon };
