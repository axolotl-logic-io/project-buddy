# API

These cases cover the site's versioned API under `/api/v1`, which scripts and other programs use to work with a user's quests. The caller is the user of the request's session cookie. Every answer is JSON: one record, a list, or an error with the status its code names.

## use_case_api_quests

- **Intent:** List, read, start and change quests through the API.
- **Prerequisites:** [`use_case_return_signed_in`](access.md#use_case_return_signed_in), with the session cookie on each request.
- **Steps:**
  - They ask `/api/v1/me` who they are, then list their quests.
  - They start a quest with a name and a Why, read a quest and rename it.
  - They complete the quest with the status revision they last read.
- **Outcome:** `/api/v1/me` names the signed-in user. The list shows only quests open to them, their Life among them. Each start opens a new quest. A status change with a stale revision is refused as a conflict. Another user's quest is not found, whatever the request. A request with no session or an expired session gets an authorization problem, never a sign-in page.

## use_case_api_quest_records

- **Intent:** Keep a quest's scrolls and imprints through the API.
- **Prerequisites:** [`use_case_api_quests`](#use_case_api_quests).
- **Steps:**
  - They list the quest's scrolls and read one.
  - They add, edit, check off, uncheck, reorder and remove imprints, and move one to another scroll, where it takes that scroll's type.
  - They undo a change by its version.
  - They list the rites open to them.
- **Outcome:** each change answers with the scroll as it now is, with its new version. Tasks keep their task numbers, including when moved to another task scroll. A missing scroll or imprint is not found. Another user's scrolls are not found.

## use_case_api_performance

- **Intent:** Perform a rite on a scroll through the API.
- **Prerequisites:** [`use_case_api_quests`](#use_case_api_quests).
- **Steps:**
  - They start a performance of a rite on one of the quest's scrolls.
  - They send a message from text, read the performance, then stop it.
- **Outcome:** a message adds its imprint to the scroll and waits for the rite's reply, which follows the rite's reply order. A request may propose a reply as `reply`, either `{"kind": "reply", "index": N}` or `{"kind": "final"}`. The site keeps it only when the rite could give it next, and otherwise chooses one itself. A rite that concludes ends the performance with its final reply, and the performance then shows both with their authors. Sending a message requires an active performance. A quest's members can read its performances; anyone else gets not found.
