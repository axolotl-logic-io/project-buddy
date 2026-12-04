// The appearance lives in a browser cookie. On a streamed page a script
// applies it before the first paint (SAVED_THEME_SCRIPT); a complete page,
// for a browser without scripting, has it in its first HTML. The site
// panel updates the document and cookie together.
import {
  DEFAULT_THEME_CHOICE,
  parseThemeChoice,
  THEME_IDS,
  THEME_MODES,
  type ThemeChoice,
  type ThemeMode,
} from "@/themes/themes.ts";

const COOKIE_NAME = "theme";
const TIMER_THEME_PARAM = "theme";
const TIMER_LINK_PATH = /^\/timer\/[^/]+\/[^/]+\/[^/]+$/u;
const APPEARANCE_PREFERENCE_PATH = "/api/appearance";
// The cookie's value is "<theme>.<mode>", such as "parchment.dark".
const COOKIE_VALUE_SEPARATOR = ".";
const SECONDS_PER_DAY = 86_400;
const DAYS_PER_YEAR = 365;

// The attributes on <html> that contract.css and the theme files select on.
// Exported for choose-theme.ts and for the tests that check the CSS and the
// applied choice; the rest of the app goes through the functions below.
const THEME_ATTRIBUTE = "data-theme";
const MODE_ATTRIBUTE = "data-mode";
const PREFERRED_MODE_ATTRIBUTE = "data-preferred-mode";

function themeAttributes(
  choice: ThemeChoice,
  override?: ThemeMode,
): {
  readonly [THEME_ATTRIBUTE]: ThemeChoice["theme"];
  readonly [MODE_ATTRIBUTE]: ThemeMode;
  readonly [PREFERRED_MODE_ATTRIBUTE]?: ThemeMode;
} {
  if (override !== undefined) {
    return {
      [THEME_ATTRIBUTE]: choice.theme,
      [MODE_ATTRIBUTE]: override,
      [PREFERRED_MODE_ATTRIBUTE]: choice.mode,
    };
  }
  return { [THEME_ATTRIBUTE]: choice.theme, [MODE_ATTRIBUTE]: choice.mode };
}

const DEFAULT_THEME_ATTRIBUTES = themeAttributes(DEFAULT_THEME_CHOICE);

// Each preview resolves its own palette without changing the page's choice.
// The picker receives opaque attributes; their names remain in this module.
const THEME_SWATCHES = THEME_MODES.map((mode) => ({
  mode,
  attributes: {
    [THEME_ATTRIBUTE]: DEFAULT_THEME_CHOICE.theme,
    [MODE_ATTRIBUTE]: mode,
  },
}));

// Missing, invalid and retired values resolve through the appearance catalog.
function parseThemeChoiceCookie(value: string | undefined): ThemeChoice {
  const [theme, mode] = (value ?? "").split(COOKIE_VALUE_SEPARATOR);
  return parseThemeChoice({ theme, mode });
}

function applyThemePreference(choice: ThemeChoice): void {
  const root = document.documentElement;
  root.setAttribute(THEME_ATTRIBUTE, choice.theme);
  if (root.hasAttribute(PREFERRED_MODE_ATTRIBUTE)) {
    root.setAttribute(PREFERRED_MODE_ATTRIBUTE, choice.mode);
    return;
  }
  root.setAttribute(MODE_ATTRIBUTE, choice.mode);
}

function parseTimerTheme(
  raw: string | readonly string[] | null | undefined,
): ThemeMode | undefined {
  let mode = raw;
  if (typeof raw !== "string") {
    mode = raw?.[0];
  }
  return THEME_MODES.find((candidate) => candidate === mode);
}

function timerThemeOverride(
  pathname: string,
  search: Pick<URLSearchParams, "get">,
): ThemeMode | undefined {
  if (!TIMER_LINK_PATH.test(pathname)) {
    return undefined;
  }
  return parseTimerTheme(search.get(TIMER_THEME_PARAM));
}

// While a Timer link sets the visible mode, the document keeps the browser's
// preference so leaving the link can restore it even during a pending save.
function applyThemeOverride(mode: ThemeMode | undefined): void {
  const root = document.documentElement;
  const preferred = root.getAttribute(PREFERRED_MODE_ATTRIBUTE);
  if (mode !== undefined) {
    const current = preferred ?? readAppliedMode() ?? DEFAULT_THEME_CHOICE.mode;
    root.setAttribute(PREFERRED_MODE_ATTRIBUTE, current);
    root.setAttribute(MODE_ATTRIBUTE, mode);
  } else if (preferred !== null) {
    root.removeAttribute(PREFERRED_MODE_ATTRIBUTE);
    root.setAttribute(MODE_ATTRIBUTE, preferred);
  }
}

// Both save paths use the same cookie name, scope and lifetime.
function themeChoiceCookie(choice: ThemeChoice): {
  readonly name: string;
  readonly value: string;
  readonly path: string;
  readonly sameSite: "lax";
  readonly maxAge: number;
} {
  return {
    name: COOKIE_NAME,
    value: [choice.theme, choice.mode].join(COOKIE_VALUE_SEPARATOR),
    path: "/",
    sameSite: "lax",
    maxAge: DAYS_PER_YEAR * SECONDS_PER_DAY,
  };
}

// The streamed shell applies the browser preference and the Timer link's
// override before the first paint. Complete pages already have both in HTML.
const SAVED_THEME_SCRIPT = `(function(){
  var root=document.documentElement,modes=${JSON.stringify(THEME_MODES)};
  var saved=document.cookie.match(/(?:^|; )${COOKIE_NAME}=([^;]*)/);
  var choice=saved?saved[1].split(${JSON.stringify(COOKIE_VALUE_SEPARATOR)}):[];
  if(${JSON.stringify(THEME_IDS)}.indexOf(choice[0])>=0)root.setAttribute("${THEME_ATTRIBUTE}",choice[0]);
  var mode=modes.indexOf(choice[1])>=0?choice[1]:"${DEFAULT_THEME_CHOICE.mode}";
  var override=new URLSearchParams(location.search).get("${TIMER_THEME_PARAM}");
  if(${TIMER_LINK_PATH.toString()}.test(location.pathname)&&modes.indexOf(override)>=0){
    root.setAttribute("${PREFERRED_MODE_ATTRIBUTE}",mode);
    mode=override;
  }
  root.setAttribute("${MODE_ATTRIBUTE}",mode);
})()`;

function readThemeChoiceCookie(): string | undefined {
  const prefix = `${COOKIE_NAME}=`;
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(prefix))
    ?.slice(prefix.length);
}

// A client-rendered error recovery can start with a fresh document.
function applySavedThemeChoice(): void {
  const saved = readThemeChoiceCookie();
  if (saved !== undefined) {
    applyThemePreference(parseThemeChoiceCookie(saved));
  }
  const { pathname, search } = globalThis.location;
  applyThemeOverride(timerThemeOverride(pathname, new URLSearchParams(search)));
}

// For useThemeChoice: calls onChange whenever the applied choice changes, and
// returns the function that stops it.
function subscribeToThemeChoice(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: [
      THEME_ATTRIBUTE,
      MODE_ATTRIBUTE,
      PREFERRED_MODE_ATTRIBUTE,
    ],
  });
  return (): void => {
    observer.disconnect();
  };
}

// The attributes as applied to the page, unchecked.
function readAppliedTheme(): string | null {
  return document.documentElement.getAttribute(THEME_ATTRIBUTE);
}

function readAppliedMode(): string | null {
  return document.documentElement.getAttribute(MODE_ATTRIBUTE);
}

function readPreferredMode(): string | null {
  return (
    document.documentElement.getAttribute(PREFERRED_MODE_ATTRIBUTE) ??
    readAppliedMode()
  );
}

export {
  APPEARANCE_PREFERENCE_PATH,
  applySavedThemeChoice,
  applyThemeOverride,
  applyThemePreference,
  COOKIE_NAME as THEME_COOKIE_NAME,
  DEFAULT_THEME_ATTRIBUTES,
  MODE_ATTRIBUTE,
  parseThemeChoiceCookie,
  parseTimerTheme,
  readAppliedMode,
  readAppliedTheme,
  readPreferredMode,
  SAVED_THEME_SCRIPT,
  subscribeToThemeChoice,
  THEME_ATTRIBUTE,
  THEME_SWATCHES,
  TIMER_THEME_PARAM,
  themeAttributes,
  themeChoiceCookie,
  timerThemeOverride,
};
