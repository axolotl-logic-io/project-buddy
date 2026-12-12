# Access

The conventions for these cases are in [the index](README.md#conventions). Anyone can create an account after verifying their email; signing in is by an emailed link ([Accounts](accounts.md)).

## use_case_visit_signed_out

The user opens a page that requires sign-in without being signed in.

- **Prerequisites:** none.
- **Steps:**
  - The user opens a page, either from a bookmark or by typing the address. The address requires sign-in, such as Quests or a quest, or does not exist.
  - The site shows the sign-in page instead of the page.
- **Outcome:** the sign-in page shows the site's name, the email field, a link to the sign-up page and the site panel's button. The site panel offers Sign up and Log in links under You. It also offers Ivory Vellum, Soot & Brass and Espresso Leather appearances and a Credits link. Timer, Credits, sign-up and emailed sign-in pages remain public. It doesn't ask for a shared code. No one's quests or scrolls appear.
- **Next:**
  - [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link): the user has an account.
  - [`use_case_sign_up`](accounts.md#use_case_sign_up): the user has no account yet.

## use_case_return_signed_in

The user comes back to the site later on the same browser.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link), less than 30 days earlier, and the user has not signed out since.
- **Steps:**
  - The user opens the site at any page, such as a bookmarked quest.
  - It goes straight to the page the user asked for, without asking them to sign in.
- **Outcome:** the header and content of the bookmarked page appear together. The user does not have to sign in again.
- **Next:**
  - [`use_case_open_quest`](quests.md#use_case_open_quest): return to a quest.
  - [`use_case_view_quests`](quests.md#use_case_view_quests): look over their quests.
  - `use_case_session_expired`: the user has been away for more than a month.

## use_case_session_expired

The user returns after their sign-in has lapsed.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link), more than 30 days earlier.
- **Steps:**
  - The user opens a page from a link on a page they left open, or enters its address.
  - The site shows the sign-in page.
- **Outcome:** every page that requires sign-in shows the sign-in page until the user signs in again with a new emailed link. Once the user does, the user is signed in for another 30 days.
- **Next:**
  - [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link): sign in again.

## use_case_change_auth_page

The user follows a link between the sign-in and sign-up pages.

- **Prerequisites:** none.
- **Steps:**
  - The user follows the link to sign up.
  - The user goes Back, then Forward.
- **Outcome:** during a page change, the current page stays visible. The trail band shows an indicator and announces “Loading page…” until the new page or its error is ready. Then the new content replaces the old content in one step. Back and Forward behave the same way. The user can open the Site panel while Sign up loads. The same indicator runs whenever anything else on the page is loading, such as a busy button, without announcing a page. The indicator stays still when the user prefers reduced motion.
- **Next:**
  - [`use_case_sign_up`](accounts.md#use_case_sign_up): verify the user's email and create an account.

## use_case_content_stays_still

The user acts on a signed-in page, or follows a link to another, while reading it on a phone or a wide screen.

- **Prerequisites:** the user is signed in.
- **Steps:**
  - On Home, the user marks and unmarks a recurring task's period or adds a task with Quick Add.
  - On a quest's Overview, the user increments a tally.
  - The user starts the Timer, or starts a new quest.
  - The user follows a link to each signed-in page.
- **Outcome:** nothing on the page moves that the user didn't change, while the action saves and once the server replies. A notice takes the place of what it replaces, such as the amount field that saving a tally closes, and its room stays when it goes, so what follows it stays put. Content the user didn't change moves only when an imprint they added pushes what follows it in its own scroll, such as the tasks below a new task.

## use_case_open_missing_page

The user follows a link to a missing quest or an unknown address.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - The user opens an old, mistyped or garbled link to a quest, or an address the site does not have.
  - The site says the quest cannot be found, or, for any other address, that the page cannot be found.
- **Outcome:** the page says it cannot be found and links back to their quests. A missing quest is named as a quest. An unknown address gets the generic page notice. Their quests are unchanged.
- **Next:**
  - [`use_case_view_quests`](quests.md#use_case_view_quests): find what the user was looking for.
