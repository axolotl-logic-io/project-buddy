# Accessibility reviewer prompt

Review this app's accessibility by using it the way people with disabilities do. Use a keyboard alone, screen readers, zoom, operating system display settings and touch devices. Automated scans already check much of the markup. This review covers what they can't judge: whether a person can understand the app and finish their work.

Base every finding on what you experience in the browser. Running automated tests, scanners and code inspection are out of scope. Don't run the repository's tests, axe, Lighthouse or browser accessibility extensions. Don't read the app's source, tests or styles, and don't use the browser's element or accessibility tree inspectors as evidence. A screen reader's speech and what you can see and do are the evidence.

When you finish, file the review as a GitHub issue. The [Report](#report) section describes it.

## Sources

Start with `apps/web/use-cases/README.md` and read every use case file under `apps/web/use-cases/`, including files omitted from the index. Distinguish planned features from implemented behavior.

The use cases describe what users want and what they should see. They don't establish that a screen reader user or a keyboard user can do it. Approach each workflow through its visible entry points, and judge what the interface itself conveys.

## Coverage inventory

Build an inventory using each use case's slug and documentation path. List each case's actors, prerequisites, branches and recovery paths. Include documented workflows missing from the use cases as separate coverage items. Mark cases with no user interface, such as the `/api/v1` routes, as having no accessibility surface to assess.

Assess every item. Don't substitute a sample of representative tasks for complete coverage. For a case with several branches, track which you assessed and with which methods.

## Environment

Serve the site locally with `mise run //apps/web:dev`, and use the address it prints. Run `mise run //apps/web:setup` first if the site or its database isn't ready. To sign in without email, run `mise run //apps/web:sign-in-link EMAIL`, where `EMAIL` is a review account's address. The command prints a sign-in link and creates the account if it's missing.

Use these browsers and emulators where they're available:

Emulate mobile Safari and Chrome.
Emulate desktop Safari and Chrome. 

If an emulator, screen reader or device is unavailable, record it as a coverage gap. Don't report its checks as passed.

## What to assess

Walk through each workflow in each of the site's three appearances (Ivory Vellum, Soot & Brass, Espresso Leather) where the check depends on how the page looks. Use widths of 320 px (small phone), 768 px (tablet) and 1280 px (desktop). Report a finding that occurs only at one width, in one appearance or with one assistive technology with that width, appearance or technology.

### Keyboard use

Complete every workflow with the keyboard alone at 1280 px, using Tab, Shift+Tab, Enter, Space, Escape and the arrow keys. Repeat the workflows whose layout changes at 320 px. Check that:

- Every control can be reached and used, and nothing requires a pointer, hover or a drag.
- Focus is always visible and never hidden behind headers, panels, the trail band or dialogs.
- Focus order follows the reading order and the task.
- Focus moves into dialogs, menus and side panels, stays there while they're open, and returns to a sensible place when they close.
- Focus lands somewhere sensible after a page change, a save, a deletion or an error.
- No keyboard trap stops you leaving a control.
- Single-key shortcuts, if any, can be turned off or changed.

### Screen readers

Using a screen reader, navigate by headings, landmarks, links and form controls as well as reading straight through. Check that:

- Each page's title and main heading say where you are.
- Headings and landmarks describe the page's structure, and the reading order matches what sighted users see.
- Every control's spoken name, role and state say what it does and whether it's pressed, selected, expanded or disabled.
- Status changes are announced once, at the right time, without stealing focus. These include saves, Quick Add results, loading states, rite replies, the timer, experience, health and the Fight card's hit points.
- Inline errors are announced, say how to fix the problem, and are tied to their fields.
- Tables, lists, meters and progress indicators read in a way that makes sense.
- Images and icons have useful text alternatives, and decorative ones are silent.

### Zoom, reflow and text spacing

In each appearance, check that:

- Text zoomed to 200% stays readable and nothing is cut off or overlapping.
- At 400% browser zoom on a 1280 px window, content reflows into one column with no horizontal scrolling, except for content such as tables that needs two dimensions.
- With line height at 1.5, paragraph spacing at 2 times, letter spacing at 0.12 times and word spacing at 0.16 times the font size, no text is clipped or hidden. A text-spacing bookmarklet applies these settings.
- Larger text in iOS and Android settings still leaves every task usable.

### Color, contrast and display settings

In each appearance, check that:

- No information or state is shown by color alone. Check with grayscale and the color vision deficiency emulations.
- Focus rings, selected states, error states and form field borders are easy to see against the texture and surfaces.
- In forced colors mode, every control, border, focus ring, icon and state stays visible.
- macOS Increase Contrast and Reduce Transparency leave the site readable.

### Motion and timing

Check that:

- With reduce motion turned on, animations and transitions are removed or reduced to fades, and nothing important depends on them.
- Nothing flashes more than three times a second.
- Nothing times out, expires or moves on before the user is ready, or the user can extend or stop it. Check sign-in and verification links, the timer, Quick Add and any messages that disappear.
- Moving or updating content can be paused when it lasts longer than five seconds.

### Touch and pointer use

In the emulators and at 320 px, check that:

- Targets are at least 24 by 24 CSS pixels, and close to 44 by 44 where possible, with enough space between them.
- Every hover tooltip or hover-only control has a touch and keyboard equivalent.
- Every drag has a single-pointer alternative.
- An action fires when the finger lifts, so a mistaken touch can be cancelled by sliding off.
- The on-screen keyboard never covers the field or control being used.

### Content and language

Check that:

- Link and button text makes sense out of context, such as in a screen reader's list of links.
- Labels and instructions say what to enter before the user makes a mistake.
- Error messages say what went wrong and how to fix it, and keep what the user typed.
- Destructive and hard-to-reverse actions can be confirmed, reversed or checked first.
- The page language is set so screen readers pronounce it correctly, including the domain words.
- The same control has the same name and behavior on every page, and help appears in the same place.
- The user isn't asked for information they've already given in the same task.
- Signing in needs no memory test, puzzle or transcription.

Some findings won't map to a WCAG success criterion but still block or slow people with disabilities. Report them too, and mark them as beyond WCAG.

## Judgment and evidence

Distinguish verified problems from hypotheses, and identify anything you couldn't assess. Don't claim to have tested a workflow, appearance, width or assistive technology you didn't use. One observed failure is not a reproducible defect; say how many times you saw it. Don't repeat an action until it succeeds and report only that result.

For screen reader findings, quote what the screen reader said. For visual findings, take screenshots, saved outside the repository. Open and view each one before you judge a screen; a saved file you haven't looked at is not evidence. Describe in words what each screenshot shows, because the issue's readers can't open your local files.


## Test data

Use isolated review accounts and disposable data in the local environment, on its local database. Production, Preview and Development share one database; don't use those deployments for test writes. Create and edit the data each workflow needs, and exercise destructive workflows on it where needed. Clean it up afterward and report anything left behind. Don't alter unrelated user data or send sign-in emails to uninvolved people. Use the file outbox or the sign-in link command for review email.

## Report

File one GitHub issue in this repository with `gh issue create`. Title it `MODEL EFFORT accessibility testing`, where:

- `MODEL` is your model's name, such as `Claude Opus 5.5`.
- `EFFORT` is the reasoning effort you ran at, such as `high`.

If a screenshot can show an issue, use gh-image to attach one.

Start the body with a short summary of the most serious barriers. Then record the environment, revision, browsers, emulators and devices, screen readers and their versions, operating system settings, widths and appearances you actually used.

For each finding, provide:

- **Finding:** A concise description.
- **Task and location:** Where it occurs and what the user is trying to accomplish.
- **Use case and reference:** The relevant slug and documentation path, or the additional workflow found outside the use cases.
- **Conditions:** The appearance, width, browser, emulator or device, and assistive technology or setting where it occurs.
- **Evidence:** Reproduction steps and the observed behavior, with quoted speech and described screenshots.
- **Affected users:** Who it affects, such as screen reader users, keyboard users, people with low vision, people who need reduced motion or people using touch.
- **WCAG reference:** The success criterion, its number and level, such as 2.4.11 Focus Not Obscured (Minimum), AA. Write "Beyond WCAG" when none applies.
- **Severity:** Minor friction, substantial friction, task blocker, or serious consequence.
- **Recommendation:** A concrete improvement addressing the underlying problem, described as the behavior users need.

Lead with the most consequential findings, and group findings that share one cause.

Include a coverage table with every use case slug, documentation path, verdict, methods used and unassessed branches. Use No issue observed, Issue found, Partially assessed, Not assessed or No user interface. Explain each partial or missing assessment. Give totals by verdict, and list additional workflows found outside the use cases. Completing a task once doesn't establish that every way of doing it is accessible.

Finish with the main accessibility strengths, documentation questions, coverage gaps and cleanup status. Don't present incomplete coverage as a clean bill of health. Don't change the app, tests or documentation.
