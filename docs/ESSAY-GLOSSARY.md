# Essay glossary

This glossary adds the Essay list type's terms to the [Project Buddy glossary](GLOSSARY.md). Use these terms in code, copy, prompts, docs and issues, as that glossary describes. Where a term here uses a word from that glossary, such as _quest_, _reference_, _tally_ or _quest panel_, the word keeps its meaning there.

## Essays

### Essay

A list whose content is one piece of writing, kept as an [outline](#outline) of sections and paragraphs. The list's name is the essay's title. The quest owner and quest members write, cite and export it. An essay cites references from the quest's Zotero Collection lists. Like a Zotero Collection list, an essay can't change to another list type, and it stays out of Quick Add, the add box's lists, moves and performances.

### Outline

The tree that holds an essay. The essay is its root. Below the root, [sections](#section) group sections and paragraphs, nested as deep as the writer needs, and [paragraphs](#paragraph) are its leaves. A section or the root can hold sections and paragraphs side by side. Each node keeps its place among its siblings. The writer can reorder sections and paragraphs, or move them into another section or the root.

### Essay page

The essay's List page: its outline, with sections that fold open and closed and paragraphs shown by their first words and word counts. Its dock holds **Write**, which opens the paragraph the user last edited, **+ Paragraph**, **+ Section** and **Tools**, which opens the [quest panel](GLOSSARY.md#quest-panel) on its [Essay tab](#essay-tools).

### Section

A named group of sections and paragraphs, such as _Introduction_ or _Counterarguments_. Every section has a name, and paragraphs have none. A section's name is for the writer: [Export](#export) leaves it out unless the writer turns on **Section headings**. A section with no paragraphs in it, at any depth, is a plan the writer hasn't written yet. Export leaves it out.

### Paragraph

A leaf of the outline: one block of prose, with its [citations](#citation) in place in its text. The writer writes and edits paragraphs only in the [paragraph editor](#paragraph-editor). The outline shows each paragraph by its first words.

### Paragraph editor

The place where the writer writes one paragraph's prose and inserts its citations. Its dock holds **Previous**, **Context**, **Cite** and **Next**, within reach of the thumb and above the keyboard. When the writer starts a new paragraph inside the editor with a blank line and saves, the site splits the text into paragraphs in that place in the section: the first keeps its identity, and the others are new. Saving a paragraph with no text removes it. **Join with previous paragraph** adds the paragraph's text and citations to the end of the paragraph before it in its section, and removes it.

**Previous** and **Next** move the editor through the paragraphs in essay order, across sections.

**Context** chooses which other paragraphs the editor shows around the one being edited: **None**, **Before**, **After**, **Both** or **All**. Before and After show the neighbor in essay order, which can come from another section. All shows every paragraph of the essay. The other paragraphs are read-only and quieter than the paragraph being edited. Context starts at None, and this browser keeps the choice.

When someone else saved the paragraph after the writer opened it, the site refuses the save. It shows the newer text beside the writer's own, so they can copy what they need and save again.

## Citations

### Citation

A link from a place in a paragraph to one reference in a Zotero Collection list of the same quest. The writer adds one with **Cite** in the paragraph editor, at the cursor, usually at the end of the sentence it supports. In the paragraph editor, a citation reads as its citation text in brackets, such as _[Barry 112]_. A citation keeps its place as the text around it changes, and deleting it from the text removes it. Tapping it shows its reference, its citation text, **Remove** and **Open in Zotero**.

A citation keeps a copy of its reference's Works Cited entry and default citation text. That way it still exports after its reference leaves Zotero or its list is removed, and the essay marks it **no longer in Zotero**.

### Citation picker

What **Cite** opens: a sheet with a search of every Zotero Collection list in the essay's quest, matching the references' Works Cited entries. It leaves out buried references until the writer's search matches one. It shows a work that is in several lists once.

### Citation text

What a citation puts inside the parentheses on export, such as `Smith` in _(Smith)_. The **default citation text** comes from Zotero's Modern Language Association (MLA) in-text citation for the reference. Each Zotero sync refreshes it.

The writer can give one citation **own citation text**, which replaces the default entirely. Examples are `Smith 23` for a page, `Smith, par. 4` for a paragraph, or `23` when the sentence already names Smith. Clearing own citation text returns the citation to the default. Avoid the term _citation key_: Zotero tools use it for an item's identifier, such as `smith2020`.

## Writing and export

### Essay tools

The **Essay** tab of the [quest panel](GLOSSARY.md#quest-panel) on an essay's pages, beside its **Timer** and **Quest** tabs. It shows the word count, the day totals of the last seven quest days, how many words remain until the next [writing experience](#writing-experience), and **Export**. The quest panel keeps its last tab in this browser.

### Word count

The number of words in the essay's paragraphs. Section names and citations don't count. Like a [tally](GLOSSARY.md#tally), an essay has a **day total** on each quest day: how much its word count rose or fell since the end of the previous quest day. Home's **Tallies** shows an essay's day totals beside the quest's tallies, read-only, since only writing changes them.

### Writing experience

The [experience](GLOSSARY.md#experience) an essay earns: 1 for each hundred words of the highest day total it reaches in a quest day. When a save lifts that highest day total past a new hundred, the writer who saved earns 1 experience for each hundred passed, as an [event](GLOSSARY.md#event). A day that loses words takes no experience back, so cutting is never punished. Words cut and written again on the same day earn nothing until the day total passes its highest point.

### Sprint

One work period of a [timer schedule](GLOSSARY.md#timer-schedule) that the user follows, and the words they wrote in it. A sprint's **sprint words** are how far the user's own saves raised or lowered the word count of the essays that timer covers, from the period's start to its end. A quest panel's Timer covers the quest's essays. The [global timer](GLOSSARY.md#global-timer) covers every essay open to the user. During Work, the Timer shows the sprint words so far, and during Break it shows the words of the sprint just ended. The Timer also lists the day's sprints that had writing, each with its sprint words. Sprints earn no experience of their own.

### Export

The essay flattened into readable prose. Export puts the essay's title first, then each paragraph in outline order. Citations that sit together share one parenthetical, with their citation text joined by semicolons, as in _(Smith 23; Lee)_. A parenthetical placed just after a sentence's closing punctuation moves before it, so _sharply. [Smith 23]_ exports as _sharply (Smith 23)._

A **Works Cited** list follows, with one entry for each cited work, in Works Cited order. **Section headings** puts each section's name above its paragraphs.

The **Export page** has a tab for each format: **Rich** and **Plain** text to copy, and **Markdown** and **Word** to download. A Word document is in MLA format: double-spaced, with Works Cited entries in hanging indents. Each tab shows exactly what its format gives, and one button copies or downloads it.
