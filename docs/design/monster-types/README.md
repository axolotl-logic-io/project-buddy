# Monster stat sheet mockups

These are the approved mockups for monster stat sheets ([#1512](https://github.com/axolotl-logic-io/project-buddy/issues/1512)). Autumn approved them on 2026-12-05. Each one has an HTML source and a PNG in the Parchment theme's light appearance.

| Screen | Mockup | Source |
| --- | --- | --- |
| Badlands: stat sheets, badges and monsters whose work is not in scope | [PNG](badlands.png) | [HTML](badlands.html) |
| Home's Fight card for three stat sheets | [PNG](fight-cards.png) | [HTML](fight-cards.html) |
| Activity Log: word hits, a fight start, a bite and a word shortfall | [PNG](activity-log.png) | [HTML](activity-log.html) |

## Visual comparison

A pull request that builds one of these screens must include a visual comparison. Capture the built screen in the same state as its mockup. Use Parchment light at 390 px and at 1280 px, then repeat at 390 px in Parchment dark. Put each capture next to its mockup in the pull request, and list every difference with the reason for it. Review checks the layout, the order of elements, the labels, the meters and which colour role each part uses.

The mockups copy colour values and fall back to Georgia and the system font. The build uses the theme's tokens and fonts, so exact colours, fonts and spacing may differ. Those differences need no reason. Dashed blue outlines and blue notes mark what is new; they are not part of the design.

Remove these files once every screen they show has shipped.
