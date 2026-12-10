# Performances

The conventions for these cases are in [the index](README.md#conventions). A performance is a rite performed on one scroll of a quest. Each message adds one imprint to that scroll, and the rite replies.

## use_case_perform_rite

The user starts a performance on one of the quest's scrolls, then stops it.

- **Prerequisites:** a quest open to the user, as its owner or a member, and Rites turned on ([`use_case_turn_on_rites`](accounts.md#use_case_turn_on_rites)). A start or Stop applies to everyone in the quest who has Rites on.
- **Steps:**
  - On the quest's Overview, the user chooses the candle, Perform a rite, in a scroll's section.
  - In the dialog that opens, they choose a built-in rite or one of their own, each shown with its first message for that scroll, and choose Perform.
  - Later, they choose Stop beside the performance.
- **Outcome:** the dialog names the scroll and has the first rite chosen. Cancel, Close, Escape or a click outside closes it without performing. Choosing Perform closes the dialog and the trail band shows its loading indicator. Once the server saves the start, the performance appears on Overview after the scroll sections, with the rite's first message, such as "Let’s brainstorm for Ideas. What comes to mind first?" The scroll sections stay in place and have no candle while it runs. The page scrolls to the performance's composer, and focus goes to the performance's name. It stays active across visits, for everyone in the quest, until Stop ends it. If the server refuses the start, the dialog opens again with the rite chosen and says why. Starting saves the rite's name, first message and replies as a rite snapshot, so editing or forgetting the rite leaves the performance unchanged. Starting another performance ends the active one, because a quest has at most one. Stop closes the performance and the composer with a closing message the site writes with the rite’s name and the imprint count, such as "Brainstorm ends. 4 imprints added." For a Tasks scroll, it counts tasks. The imprints it added stay in the scroll.
- **Next:**
  - `use_case_send_message`: send a message.
  - [`use_case_customize_rite`](grimoire.md#use_case_customize_rite): write a rite of their own.

## use_case_send_message

The user sends a message and gets the rite's reply.

- **Prerequisites:** `use_case_perform_rite`, with the performance active.
- **Steps:**
  - The user types a message and sends it.
  - Their message appears in the performance at once, under their name.
  - The rite's reply appears at once, under their message, while the words "Saving…" beside Send show that the message is saving.
  - The user cannot send another message until the message is saved. Their next text stays in the box until they can send it.
- **Outcome:** the scroll has one new imprint holding the message's text, with the scroll's type. A reply has no head: no picture and no name. It starts where the message does, and layout alone sets it apart from people's messages. Nothing moves while the message saves. Once it is saved, or fails to save, the words "Saving…" go, and the reply and the composer stay where they are. The message and its reply are in the performance, in that order, and both are still there after the user reloads the page. The reply is one of the rite's replies, chosen in the rite's reply order ([`use_case_reply_order`](grimoire.md#use_case_reply_order)), and can prompt the user with a brainstorming or planning cue. If another member's message came first and changed which replies are due, the saved reply replaces the one shown. When a rite that concludes has given all its replies, the next message gets its final reply and ends the performance ([`use_case_conclude_rite`](grimoire.md#use_case_conclude_rite)). An empty message, or one of only spaces, cannot be sent.
- **Variations:**
  - On a Dates scroll, Send opens the Add an imprint dialog with the message as its text and the quest's today chosen ([`use_case_date_lists`](lists.md#use_case_date_lists)). **Add imprint** sends the message with the chosen day, adds the date and gets the rite's reply. Cancel, Escape or a click outside sends nothing and keeps the message in the box.
  - A message the scroll can't hold, such as one over its length limit, adds nothing. Instead of a reply, the site answers with a note that gives the character limit, such as "Use 1 to 200 characters for each task."
- **Next:**
  - `use_case_send_message`: keep sending messages.
  - `use_case_read_formatted_reply`: the reply has headings, lists or code.
  - `use_case_leave_during_reply`: the user loses their connection while sending.
  - [`use_case_reply_fails`](when-things-go-wrong.md#use_case_reply_fails): the reply does not arrive.

## use_case_read_formatted_reply

The user reads a reply laid out with headings, lists and code.

- **Prerequisites:** `use_case_send_message`, with a rite whose replies use formatting.
- **Steps:**
  - The user opens the saved reply.
  - At desktop and 320 px, the transcript keeps people's names before their messages, replies after them with no head, readable prose and a composer with usable action targets.
- **Outcome:** the reply shows no raw formatting marks, such as `**`, a leading `#` or backticks, and it looks the same after the user reopens the performance. Their own messages appear exactly as the user typed them, marks included.
- **Drafts:** unsent message text stays in this browser per viewer and performance across visits until sent or cleared.

## use_case_leave_during_reply

The user loses their connection while a message is being sent.

- **Prerequisites:** `use_case_send_message`.
- **Steps:**
  - The user reloads the page, closes it or loses their connection before the reply appears.
  - Their browser sends the message again, or the user opens the performance again.
- **Outcome:** the performance shows the message and its reply once, and the scroll holds one imprint for it. Sending the same message again adds no second imprint and no second reply. A saved reply arriving in a waiting viewer's performance preserves their unsent draft and composer focus.
- **Next:**
  - `use_case_continue_performance`: carry on from the reply.

## use_case_performance_required

- **Intent:** Send messages only during an active performance.
- **Steps:** Open a quest with no active performance. Submit a message directly.
- **Outcome:** The page shows its Overview without a composer. The request is refused before anything is saved.

## use_case_continue_performance

The user returns to the active performance.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest), with a performance active.
- **Steps:** reopen the quest and send another message.
- **Outcome:** the active performance keeps its transcript. The new message adds an imprint to the performance's scroll, and the rite replies.
- **Next:** `use_case_send_message`.

## use_case_open_missing_page

The user follows a link to a missing quest, a missing rite or an unknown address.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - The user opens an old, mistyped or garbled link to a quest or a rite, or an address the site does not have.
  - The site says the quest cannot be found, or, for any other address, that the page cannot be found.
- **Outcome:** the page says it cannot be found and links back to their quests. A missing quest is named as a quest. A missing rite or an unknown address gets the generic page notice. Their quests are unchanged.
- **Next:**
  - [`use_case_view_quests`](quests.md#use_case_view_quests): find what the user was looking for.

## use_case_breadcrumbs_in_long_performance

The user is deep in a long performance and wants to go back to their quests, without scrolling up.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest), for a quest whose active performance is longer than the screen.
- **Steps:**
  - The user scrolls down to the newest message, on a laptop or a phone.
  - The user follows the Quests link in the page header's trail band.
- **Outcome:** wherever the user has scrolled, the trail band, with the link back to their quests and the quest's name as the page's heading, and the box they write in stay on screen, and nothing covers them. The trail band stays within 112 CSS pixels on a phone and 140 on a wide screen, even when the quest's name takes two lines. The composer stays above the on-screen keyboard, and the page has no horizontal overflow at 320 CSS pixels. The page header contains one accessible breadcrumb trail, leading into the quest's name, the page's one heading. Client navigation and browser back/forward replace the trail with the destination's trail. Jumping to a message shows it below the trail band.
- **Next:**
  - [`use_case_open_quest`](quests.md#use_case_open_quest): back on the quest.

## use_case_follow_latest_messages

The user follows the latest messages and replies without repeatedly scrolling down.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest) or `use_case_send_message`.
- **Steps:**
  - The user opens the active performance. It opens at the latest reply.
  - The user sends a message. The latest reply comes into view.
  - The user scrolls up with wheel, touch or document navigation keys to read earlier messages. Following pauses as the input begins, even when content or viewport updates arrive before its scroll event.
  - The user returns to the bottom or sends another message. Automatic scrolling resumes. Focusing the composer or opening, closing or resizing the phone keyboard preserves the earlier reading position and does not resume it.
- **Outcome:** the performance follows the latest content only while the user wants to follow it. While it follows, an imprint a message adds to a scroll section above it, on Overview, moves nothing. On phones, the composer stays above the keyboard and following adapts to the available space. Scroll movements are instant, including when reduced motion is requested.
