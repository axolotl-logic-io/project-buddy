# Appearance

The conventions for these cases are in [the index](README.md#conventions).

## use_case_choose_theme

The user picks a fixed textured appearance for this browser.

- **Prerequisites:** none.
- **Steps:**
  - The user opens the site panel from the button at the left end of the breadcrumb row on any page and finds Theme, or opens Appearance in Settings.
  - They choose the Ivory Vellum, Soot & Brass, or Espresso Leather texture swatch by pointer, touch, or keyboard. The complete palette and texture apply at once, without reloading.
  - They reload the page, return in the same browser, sign out, or open the sign-in page.
- **Outcome:** the chosen swatch has an accessible name, a solid selection outline outside the texture, and a separate dashed keyboard focus outline. Swatches pair their background texture with a decorative mark that adds nothing to the accessible name. Named tooltips appear on hover, focus, or selection by touch; Escape dismisses the tooltip without changing focus or selection. The site panel and Settings offer the same three swatches, with no Light, Dark, or System control. Ivory Vellum uses the approved L1 parchment and light palette; Soot & Brass uses burgundy leather, warm charcoal surfaces, ivory text, and restrained brass; Espresso Leather uses the approved D1 leather with sepia and gold. The selection belongs to this browser and appears before the first paint, including failed pages. Operating system changes never change it. New visitors start with Ivory Vellum. Older Light and System choices use Ivory Vellum; older Dark choices use Espresso Leather. Unknown values use Ivory Vellum. The self-hosted fonts start loading with the page. The page header uses the same typography across themes. All three palettes keep readable headings, controls, syntax colors, and focus rings. Their textures scroll with the page and repeat down long pages. A slightly transparent veil of the palette's surface color covers the texture across the whole page, so the texture shows faintly through. Pages have no box of their own: their text stands on the veil and meets WCAG AA over the texture's darkest and lightest parts. Panels, dialogs and cards keep their frames. The three swatches fit a 320 px phone with 44 px touch targets.
- **Next:**
  - [`use_case_view_quests`](quests.md#use_case_view_quests): carry on in the chosen appearance.

## use_case_choose_sounds

The user chooses which soft fantasy sound effects this browser plays.

- **Prerequisites:** none. Only Experience sounds need them to be signed in.
- **Steps:**
  - They open Sounds in Settings, or Timer preferences on a running timer, signed in or not.
  - They switch Timer sounds or Experience sounds on or off.
- **Outcome:** Settings offers both switches, each with a line saying what it plays; Timer preferences offers Timer sounds alone. A new visitor has Timer sounds on and Experience sounds off. A change applies at once, to the next sound, and this browser keeps it, in every tab, signed in or out. A sound plays only for the user's own timer or their own gain, never for a quest member's change. Every sound starts softly, plays quietly, lasts under four seconds and never loops, and everything it signals still shows on the page and reaches a screen reader. A browser that won't play sound until the user has acted on the page, or a sound that fails, leaves the page and the timer as they were.
- **Next:**
  - [`use_case_timer_follow_cycle`](timer.md#use_case_timer_follow_cycle): hear each work period and break begin.
  - [`use_case_experience_feedback`](experience.md#use_case_experience_feedback): hear experience earned.

## use_case_use_on_phone

The user uses the site on their phone, in any theme, as the user does on their computer.

- **Prerequisites:** none.
- **Steps:**
  - The user opens the site on a phone held upright, as narrow as 320 px.
  - The user signs in, and goes through their quests, a quest, its scrolls, its active performance, Profile and Settings, by touch.
- **Outcome:** every page is usable at 320 px with touch, in every theme. No page scrolls sideways. Every link, button and field the user can touch is at least 24 px each way, except a link inside a sentence. The page header starts at the top of the screen with the breadcrumbs, page title and any page controls. The site panel's expand tab is built into the left edge of the breadcrumb row. On quest pages, the quest panel's expand tab is built into the right edge. The tabs are at least 44 px wide and use larger icons. Each is shaped like a folder's tab, on its panel's surface: it spans the row and the row's bottom line, with a line down the side facing the page that rounds into the bottom line. Both buttons stay pinned with the breadcrumbs. Each panel opens from that row like a drawer pulled by its tab: the open panel carries the tab out past its inner edge, where it closes the panel. The tab's lines join the panel's heading and edge lines and the row's bottom line as one, with no line doubled, in every theme. On narrow screens, each side panel opens as a modal drawer. The page beside it stays undimmed, and Tab keeps focus in the drawer. Escape, the close button, and a tap beside the drawer close it and return focus to the opening tab. The trail band updates with navigation from the site panel and browser history. Home is the root of the trail. Quests, the Grimoire and the Timer sit under Home, and Profile and Settings are top-level destinations with no parent breadcrumb. Detail trails start at Home, then their own collection. A signed-out visitor's timer trail starts at Timer. The trail band leads into the page's heading, and long names leave nothing scrolling sideways. The site panel includes Home and Quests. On a phone the site panel slides in from the left edge, starting at the breadcrumb row, and fits the screen at 320 px, with every link 44 px tall. When the user opens or closes a side panel, docked or as a drawer, it slides out from the screen's edge and back over 125 ms, with its tab on its front, so the tab starts and ends where the expand tab is and nothing shows under it. The panel speeds up as it goes either way, and keeps its spacing the whole time. The breadcrumbs make room for an open panel on wide screens. The page beside the docked quest panel or Timer preferences also makes room. The site panel opens over the page. Following a link in the site panel, or a click beside it, closes it, docked or as a drawer. A click in a dialog it opened, such as Quick Add, leaves it open. A panel that is open as the page loads shows at once. With reduced motion, panels open and close at once. The signed-in site panel's links come with the page's first HTML, not after it.

  The quest panel, site panel, and Timer preferences close when the user clicks or taps their header. On devices that support hover, the header shows the toggle's pointer and highlights the toggle until the pointer leaves.
- **Next:**
  - [`use_case_choose_theme`](#use_case_choose_theme): pick a look that reads well on their phone.

## use_case_accessible_pages

The user reads pages and operates controls in their chosen appearance.

- **Prerequisites:** none.
- **Steps:**
  - The user opens the sign-in, sign-up and Credits pages, and reads the sign-in page while sign-up loads.
  - After signing in, they visit Home, Quests, a quest's Overview, the Grimoire, a rite, the Timer, Profile and Settings.
  - They open the available dialogs, menus and editors, and read any errors those forms show.
- **Outcome:** page content, controls and feedback remain accessible in all three appearances, on a desktop and at 320 px.
- **Next:**
  - [`use_case_choose_theme`](#use_case_choose_theme): choose another appearance.
