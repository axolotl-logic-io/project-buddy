# When things go wrong

The conventions for these cases are in [the index](README.md#conventions).

## use_case_act_during_update

The user saves something while the app is updating.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - The user tries to save during a release.
  - The site shows “App is updating, try again in a few minutes.”
  - The user tries again once the release finishes.
- **Outcome:** the page and the user's draft stay in place when the save is refused. The retry saves the change once.

## use_case_storage_unavailable

The site cannot load or save the user's quests and scrolls.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - The user opens their quests or a scroll, or tries to save something.
  - The site shows a short, plain message saying it cannot reach its storage right now.
- **Outcome:** the page shows that message in place of its content. Anything the user tried to save is not there once the storage is back, not even in part. The site's log records the problem.
- **Next:**
  - [`use_case_view_quests`](quests.md#use_case_view_quests): try again later.
