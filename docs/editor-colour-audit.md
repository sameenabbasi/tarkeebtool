# Sentence editor colour audit and proposals

**Recommendation: A — Gold & graphite.** Keep the original dotted Gold-400 surround and paper. Let case colours explain the Arabic, graphite distinguish structural labels from roles, and ink indicate keyboard focus and the primary action. Don’t assign colours to اسم / فعل / حرف: a word’s type is not its case.

The proposals compare the same completed ex01 and the same-spelling `حرف جر` results in blank ex05. They were CSS-only Playwright mock-ups against the isolated dev app (desktop Chromium and iPhone 14/WebKit); see the implementation below for the live result. The comparison (`editor-next/colour/compare.html`) and its capture log (`editor-next/colour/comparison.log`) are local artifacts under `/tmp/tarkeeb-labeling-ux-audit/`, not checked into the repository. An independent review also recommended A. It reviewed the earlier editor with the double bar, so the findings below omit that now-removed shelf.

## Findings

| Dimension | Observation and problem | Proposed correction |
|---|---|---|
| **Contrast — minor issue** | Ink (`#2A1A0B`) on paper (`#FFF9EB`) is **15.99:1** and muted brown (`#634810`) is **8.11:1**; the text palette is already strong. The default outline (`#B08519`) is **3.22:1** on paper but **2.95:1** on the pale gold used on pressed/open controls. The paper pill and pale gold tab track differ by only **1.09:1**; weight is doing most of the work. | Give control edges a token with ≥3:1 on each adjacent surface. Add a short, dark selected-tab rule; don't rely on the paper pill. Keep text ≥7:1 for the main reading and controls. |
| **Palette coherence — major issue** | A small class tag, neutral role, construction label, Complete badge, and several ordinary controls all read as gold tags. On phones the same shapes have no row headings to separate them. `حرف جر` is a class and a role, not a duplicated answer. | Reserve case-coloured pills for roles. Use small square class tags and bracket-framed construction names. Keep neutral gold *inside* the diagram for roles with no case, and dotted gold *outside* for the brand. Keep the two Arabic headings and explicit `دور` / `نوع` when the names coincide. |
| **Semantic use — major issue** | Current word, group membership, the option Enter will choose, and focused field share a strong outline/glow vocabulary. Save failure uses the same text token as accusative; advisory colour also borrows from that case. Complete and Saved both use a checkmark. | Mark the current word *outside* its case border; mark a picked member with a small check and the existing count. A focus outline says where the keyboard is; an underline says which option Enter will pick; a tick says what is recorded. Use a structural Complete label and a save icon for Saved. Use a dedicated failure pair, an alert icon and recovery text only for real failures. No colour grades an analysis. |
| **Accessibility — minor issue with specific gaps** | In Chromium forced colours (`editor-next/colour/desktop-mixed-forced.png`), both `حرف جر` result backgrounds became white. Shapes and `دور` / `نوع` survived, but the focused search and current word lost their shadow-based outer cues. A selected relation likewise relies on a glow: its base style has `border: 0` even when the selected state sets a border colour. | Use real outlines plus non-colour markers. Keep labels, the relation toggle's state, dashed empty slots and the branching icon. For relation arcs, use a neutral ink plus line pattern and Arabic label; use an endpoint mark for a pending link, not another dashed empty-looking word. Test actual keyboard, touch and high-contrast states before adoption. |

Source: [`tokens.css`](../apps/web/src/styles/tokens.css), [`Chip.module.css`](../apps/web/src/ui/Chip.module.css), [`Tile.module.css`](../apps/web/src/ui/Tile.module.css), [`SearchMenu.module.css`](../apps/web/src/ui/SearchMenu.module.css), [`Diagram.module.css`](../apps/web/src/render/Diagram.module.css), [`GeneratedText.module.css`](../apps/web/src/editor/GeneratedText.module.css), [`SentenceCard.tsx`](../apps/web/src/editor/SentenceCard.tsx), and [`Inspector.module.css`](../apps/web/src/editor/Inspector.module.css). Ratios use WCAG relative luminance on the stated solid pairs. Decorative surface contrast is not a failure by itself; it is insufficient as the only state cue. This was a targeted review, not a whole-app accessibility audit.

## Two directions

| Purpose | A — Gold & graphite (recommended) | B — Warm paper & olive |
|---|---|---|
| Brand and main writing | Dotted `#E8BE45` outside the card; `#2A1A0B` on `#FFF9EB` inside. | Same. |
| Types and constructions | `#344046` on `#EEF0EF` (**9.32:1**) for square type tags; bracket-framed construction names on paper. Use graphite lines for relations that are not case bars. | Unfilled type tags with a graphite edge mark, bracketed construction names. Leave more of the interior warm. |
| Secondary controls | `#73787B` outline: **4.25:1** on paper, **3.90:1** on the graphite wash. Don't add gray panels where an edge or tag will do. | `#8A6512` outline: **5.06:1** on paper, **4.64:1** on the pale gold. |
| Where am I working? | Ink focus ring, durable cursor outline that preserves the case edge, active tool/option underline. Differentiation comes from shape and position first. | A narrow olive working mark (`#46531D`, **7.95:1** on paper; **7.36:1** on `#EFF2E6`) connects the waiting tool, current word and its picker. It goes away when the task ends. Keep true keyboard focus ink, not olive. |
| Persistence and failure | Unfilled status labels; save icon + Saved. `#733400` on `#FFEBDB` (**8.18:1**) for an operational alert with text. No change to the red accusative. | Same. Never use olive to mean “correct” or “saved”. |

A gives the clearest class/role separation with the least colour on the interface. B makes an in-progress operation easier to follow if that proves to be the bigger problem, but olive is closer to the green learner highlighter and should not become another broad wash. In both directions, preserve all case colours and follower inheritance, the paper surfaces, RTL and Amiri, and learner-initiated grouping. Don't export transient UI marks in the diagram SVG.

## Applied: Gold & Graphite

The original dotted Gold-400 workspace, paper and case palette are unchanged. Square graphite tags identify types, bracket edges identify constructions, and dashed graphite arcs connect relations. Rounded role chips and case bars still take their colour from syntactic position. The same paints are used in SVG export, without editor-only marks.

The cursor uses corner brackets outside the case edge, or a single outline when it has visible keyboard focus. Group picks have a check and relations in progress have a hollow source marker. In the picker, the field outline shows focus, an underline shows what Enter will pick, and a check shows what's already recorded. **Complete** marks finished structure, not correctness; **Saved** has a separate icon. A failed save shows a dedicated alert and **Retry save** without changing the structure status. The tools and label order did not change.

| Checked in the isolated worktree | Evidence |
|---|---|
| Gold surround, graphite type tags and construction labels, original role/case paints; picked words retain their edges | Desktop ex01 (`graphite/desktop-ex01-complete.png`), ex01 picking (`graphite/desktop-ex01-picked.png`) |
| Implied pronoun remains dashed, and dashed relations are distinct from case bars | iPhone 14/WebKit ex02 (`graphite/iphone-ex02-links.png`) |
| English search still finds both `حرف جر` choices; visible Arabic kinds and shapes distinguish them, both recorded checks show; picker controls remain reachable and at least 44 px | iPhone 14/WebKit ex05 (`graphite/iphone-ex05-same-name.png`), 320 px Chromium scrolled to the type (`graphite/compact-ex05-compact-scrolled-to-type.png`) |
| Focus, grouping checks, Enter underline and recorded checks don't depend on hue | Chromium forced colours (`graphite/desktop-ex05-forced-colours.png`), grayscale (`graphite/desktop-ex01-picked-achromatopsia.png`), deuteranopia (`graphite/desktop-ex01-picked-deuteranopia.png`), protanopia (`graphite/desktop-ex01-picked-protanopia.png`), tritanopia (`graphite/desktop-ex01-picked-tritanopia.png`) |
| Blank ex05 was labelled, grouped manually, saved and reloaded on desktop Chromium, Galaxy S8 Chromium and iPhone 14 WebKit | Completed ex05 on iPhone (`graphite/iphone-manual-groups-saved.png`), replay log (`graphite/replay.log`) |
| A simulated failed save leaves Complete intact; a 44 px Retry produces Saved and the edit survives reload (Galaxy S8, iPhone 14 and 320 px Chromium) | 320 px save alert (`graphite/compact-save-failed.png`), phone retry log (`graphite/save-phone.log`), [desktop regression](../apps/web/e2e/saving.spec.ts) |
| Adjacent-surface contrasts and standalone export | [Token contrasts](../packages/core/test/contrast.test.ts), [SVG paints](../apps/web/e2e/export.spec.ts) |

On the isolated worktree test database, `npm run e2e -w @tarkeeb/web -- --reporter=line` finished with **313 passed, 16 skipped**, then `npm test` with **1,394 passed**. Lint, typecheck, build and `git diff --check` passed. See the Playwright log (`graphite/full.log`) and test log (`graphite/unit.log`).

These checks use browser and colour-vision emulation, not physical devices or a learner study.
