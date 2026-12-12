"use client";

import {
  type ChangeEvent,
  type JSX,
  type SyntheticEvent,
  useEffect,
  useId,
} from "react";
import { ORNAMENT_MASK } from "@/components/ui/ornament-classes.ts";
import { PanelLabel } from "@/components/ui/panel-section.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import { chooseMode } from "@/themes/choose-theme.ts";
import { THEME_SWATCHES } from "@/themes/theme-choice.ts";
import { useThemeChoice } from "@/themes/use-theme-choice.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";

function chooseModeOf(event: ChangeEvent<HTMLInputElement>): void {
  chooseMode(event.currentTarget.value);
}

// The tooltip stays available while the choice has focus, including after a
// touch. Escape dismisses just the tooltip before the site panel handles Escape.
function revealThemeName(event: SyntheticEvent<HTMLElement>): void {
  event.currentTarget
    .closest("label")
    ?.removeAttribute("data-tooltip-dismissed");
}

function focusThemeChoice(event: SyntheticEvent<HTMLInputElement>): void {
  event.currentTarget.focus();
  revealThemeName(event);
}

function listenForTooltipEscape(): () => void {
  function dismissThemeNames(event: KeyboardEvent): void {
    if (event.key !== "Escape") {
      return;
    }
    const choices = document.querySelectorAll(
      "[data-theme-choice]:not([data-tooltip-dismissed]):is(:hover, :focus-within)",
    );
    if (choices.length > 0) {
      for (const choice of choices) {
        choice.setAttribute("data-tooltip-dismissed", "");
      }
      event.preventDefault();
      event.stopPropagation();
    }
  }

  document.addEventListener("keydown", dismissThemeNames, true);
  return (): void => {
    document.removeEventListener("keydown", dismissThemeNames, true);
  };
}

// Three fixed texture swatches, applied at once and remembered in this browser.
export function AppearanceChoices({
  settings = false,
}: {
  readonly settings?: boolean;
} = {}): JSX.Element {
  let inset = "mx-2";
  if (settings === true) {
    inset = "";
  }
  useEffect(listenForTooltipEscape, []);
  const choice = useThemeChoice();
  // The saved theme and mode are chosen once hydrated.
  const settling = useSettling();
  // Give each swatch its own compositing layer so the panel changing mode
  // does not change how Chromium rasterizes its masks.
  const modeGroupId = useId();

  return (
    <fieldset className="flex flex-col" data-settling={settling}>
      <PanelLabel as="legend">{THEME_COPY.modeLabel}</PanelLabel>
      <div className={`grid max-w-md grid-cols-3 gap-3 pt-10 ${inset}`}>
        {THEME_SWATCHES.map(({ mode, attributes }) => (
          <label
            className="group/appearance relative block min-h-(--target-size) min-w-0 cursor-pointer rounded-control border-1 border-transparent p-1 focus-within:outline-dashed focus-within:outline-2 focus-within:outline-focus focus-within:outline-offset-(--focus-offset) hover:border-muted has-checked:border-primary"
            data-theme-choice=""
            key={mode}
            onPointerEnter={revealThemeName}
          >
            <input
              aria-label={THEME_COPY.modes[mode]}
              checked={mode === choice.mode}
              className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-control focus-visible:shadow-none focus-visible:outline-none"
              name={modeGroupId}
              onChange={chooseModeOf}
              onClick={focusThemeChoice}
              onFocus={revealThemeName}
              type="radio"
              value={mode}
            />
            <span
              aria-hidden="true"
              className={`theme-swatch bg-(image:--page-decoration) image-quality before:mask-(--orn-swatch) after:mask-(--orn-swatch-accent) relative block h-16 w-full transform-gpu rounded-control bg-background bg-cover before:inset-swatch-ornament before:hidden after:inset-swatch-ornament after:hidden supports-[mask:none]:after:block supports-[mask:none]:before:block ${ORNAMENT_MASK}`}
              {...attributes}
            />
            <span
              className="invisible absolute bottom-full left-1/2 z-10 -translate-x-1/2 pb-2 group-first/appearance:left-0 group-first/appearance:translate-x-0 group-last/appearance:right-0 group-last/appearance:left-auto group-last/appearance:translate-x-0 group-not-data-tooltip-dismissed/appearance:group-hover/appearance:visible group-not-data-tooltip-dismissed/appearance:group-focus-within/appearance:visible"
              role="tooltip"
            >
              <span className="block whitespace-nowrap rounded-control border border-line bg-surface px-2 py-1 text-foreground text-xs">
                {THEME_COPY.modes[mode]}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
