function swatchLabel(control: Element | null): HTMLLabelElement {
  if (control instanceof HTMLInputElement) {
    const [label] = control.labels ?? [];
    if (label !== undefined) {
      return label;
    }
  }
  throw new Error("The swatch has no label");
}

function swatchMaterial(
  control: Element,
  paintUrl: RegExp,
): HTMLElement | undefined {
  const label = swatchLabel(control);
  // The texture's decorative layers are unnamed, so look for the painted layer.
  return [label, ...label.querySelectorAll<HTMLElement>("*")].find((element) =>
    paintUrl.test(getComputedStyle(element).backgroundImage),
  );
}

function isDecorativeSwatch(texture: Element): boolean {
  // The texture is inside an unnamed decorative wrapper.
  return texture.closest('[aria-hidden="true"]') !== null;
}

export { isDecorativeSwatch, swatchLabel, swatchMaterial };
