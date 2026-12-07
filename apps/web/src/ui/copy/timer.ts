// The text of the Timer: its setup page, the running timer, and the page
// for a timer link that names no schedule.

import { signedWords } from "@/essays/essay-words.ts";
import { MINUTES_PER_HOUR } from "@/timer/schedule.ts";
import { pageTitle } from "@/ui/copy/site.ts";
import { formatCount } from "./count.ts";

// "1 other" or "3 others".
function othersHere(others: number): string {
  if (others === 1) {
    return "1 other";
  }
  return `${formatCount(others)} others`;
}

// A duration in minutes as an option names it, with its hours when it is
// whole hours.
function minutesLabel(minutes: number): string {
  if (minutes === 1) {
    return "1 minute";
  }
  const hours = minutes / MINUTES_PER_HOUR;
  if (hours === 1) {
    return `${formatCount(minutes)} minutes (1 hour)`;
  }
  if (Number.isInteger(hours)) {
    return `${formatCount(minutes)} minutes (${formatCount(hours)} hours)`;
  }
  return `${formatCount(minutes)} minutes`;
}

function sprintWords(words: number): string {
  let unit = "words";
  if (Math.abs(words) === 1) {
    unit = "word";
  }
  return `${signedWords(words)} ${unit}`;
}

const PHASES = { work: "Work", break: "Break" } as const;

export const TIMER_COPY = {
  heading: "Timer",
  preferences: "Timer preferences",
  closePreferences: "Close timer preferences",
  displayLabel: "Running timer",
  dial: {
    inscription: "TEMPUS · LABOR · QUIES",
    refrain: "AS THE HOUR TURNS, BEGIN AGAIN",
  },
  nextWithMinutes: (label: string, minutes: number): string =>
    `${label} ${formatCount(minutes)} min`,
  next: (kind: keyof typeof PHASES): string => `Next · ${PHASES[kind]}`,
  title: pageTitle("Timer"),
  panelLink: "Timer",
  runningTitle: pageTitle("Running timer"),
  // A timer link's place in the trail when it names no schedule.
  unknownTrail: "Unknown timer",
  intro:
    "Work and take breaks on a repeating schedule. Share the timer's link and others follow the same schedule.",
  workLabel: "Work for",
  breakLabel: "Break for",
  minutes: minutesLabel,
  start: "Start",
  startAgain: "Start again",
  startHint: "Starts a new schedule now, beginning with work.",
  joinGlobal: "Join global timer",
  joinGlobalHint:
    "Joins the schedule everyone with these durations shares. It is already running, so you may join partway through work or a break.",
  scheduleName: (workMinutes: number, breakMinutes: number): string =>
    `Work ${formatCount(workMinutes)} · Break ${formatCount(breakMinutes)}`,
  phase: (kind: keyof typeof PHASES): string => PHASES[kind],
  remainingLabel: "Time left",
  headerLabel: "Global timer",
  headerSeparator: " · ",
  sprintsToday: "Today’s sprints",
  sprintWords,
  thisSprint: (words: number): string => `${sprintWords(words)} this sprint`,
  // What a screen reader hears once, as each phase begins.
  phaseStarted: (kind: keyof typeof PHASES): string => `${PHASES[kind]} time.`,
  // The count of others in the trail band.
  others: (others: number): string => `${othersHere(others)} here`,
  othersUnavailable: "Unknown others",
  startNewTimer: "Start new timer",
  // The Timer preferences group that holds Copy link and Make Stream URL.
  share: "Share",
  shareHint: "Anyone who opens the link follows this schedule.",
  makeStreamUrl: "Make Stream URL",
  closeStreamUrl: "Close Make Stream URL",
  streamWork: "Work (minutes)",
  streamBreak: "Break (minutes)",
  streamTheme: "Focus theme",
  streamUrl: "Focus URL",
  streamCopy: "Copy URL",
  streamCopyFailed:
    "The URL couldn't be copied. Select and copy it from the Focus URL field.",
  streamOpen: "Open Focus Timer",
  streamPreview: "Browser Source preview",
  streamHint:
    "Paste the Focus URL into an OBS Browser Source or another streaming app.",
  streamInvalid: "Enter a supported whole number of minutes for each period.",
  copyLink: "Copy link",
  // What Copy link reads for a moment after a copy.
  copiedLabel: "Copied",
  copyFailedLabel: "Copy failed",
  // What a screen reader hears after a copy.
  copied: "Link copied.",
  copyFailed: "The link couldn't be copied. Copy it from the address bar.",
  invalidHeading: "This isn't a timer link",
  invalid:
    "This link doesn't name a timer the site can show. Timer links hold a work length and a break length in whole minutes, and a start time that has already passed.",
  invalidAction: "Set up a timer",
} as const;
