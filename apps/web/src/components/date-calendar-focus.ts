// The chosen day is the day that takes Tab.
function chosenCalendarDay(within: HTMLElement): HTMLButtonElement | undefined {
  return Array.from(
    within.querySelectorAll<HTMLButtonElement>("button[data-day]"),
  ).find(({ tabIndex }) => tabIndex === 0);
}

export { chosenCalendarDay };
