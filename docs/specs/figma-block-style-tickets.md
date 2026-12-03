# Forma · Block Style inspector tickets

> [!important] How to use
> Work through the unchecked tickets in order. Start each in a fresh Codex chat in this repository and paste its prompt. Ticket 1 creates the shared control inventory. Later tickets use that file and include their own direct Figma references.
>
> Use the [contextual inspector](https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223) for the panel layout and the [expanded style settings](https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264) for conditional fields. The current editor already implements some controls. Extend working behavior and use Figma’s example values only when exercising the controls.

## Progress

- [ ] 1. Control inventory and block applicability
- [ ] 2. Style storage, cascade and preview targets
- [ ] 3. Contextual inspector, navigation and search
- [ ] 4. Flex, Grid and child placement
- [ ] 5. Dimensions, spacing and positioning
- [ ] 6. Typography and text flow
- [ ] 7. Layered fills and image framing
- [ ] 8. Borders, corners, outlines and visibility
- [ ] 9. Shadows, filters, clipping and masks
- [ ] 10. Ordered 2D and 3D transforms
- [ ] 11. Responsive rules, selector states and queries
- [ ] 12. Transitions, keyframes and reduced motion
- [ ] 13. Advanced controls and custom declarations
- [ ] 14. Figma coverage and end-to-end acceptance

---

## Ticket 1 — Control inventory and block applicability

**Model:** GPT-6.2 Astra · High  
**Completion:** Every control in the two frames has an owner, a visibility rule, a preview target and an acceptance check.

```text
Planning and repository inspection only. Create docs/specs/figma-block-style-controls.md as the implementation reference for the remaining tickets. Transcribe both Figma frames, reconcile overlapping controls, and record what already works, what is partial, and what is missing. Treat displayed values as examples. Record any unresolved interaction or option list as a design decision with a proposed behavior. Keep the set of visual settings bounded by the two frames.

Map controls across Section, Box, Stack, Grid, Heading, Text, Image, Button, Divider, Card, Quote, Stat, Accordion, Form, Navigation, Footer and Input. Trace how new presets and older single-block documents render. For each control family record the selected element, applicable parent/display/state, actual DOM target, and a positive and negative check. Box styling belongs to the visible box, typography to a text-bearing target, object fit to the image, container layout to the parent and item placement to its direct child. Show applicable box controls on text blocks too. Record narrow exceptions such as single-line inputs. Close by checking both frames row by row, including Resize and Hide on Desktop.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 2 — Style storage, cascade and preview targets

**Model:** GPT-6.2 Astra · High  
**Completion:** Existing pages retain their appearance, and scoped changes reach the intended element in the preview.

```text
Trace the current document operations, responsive resolver, storage and preview renderer. Extend them where the inventory requires scoped rules, ordered values, or keyframes. Establish how a rule identifies its node, breakpoint, selector state and query conditions, how conflicts resolve, and how a local reset removes only its target. Use one value-resolution path for inspector and preview. Decide how style families target the visible element, layout item or media content. Keep editor chrome outside authored styles.

Verify an older saved page containing a custom value and a Mobile override. Opening, selecting and switching viewport must preserve its values. Exercise scoped set/reset, undo/redo, duplication with independent edits, and save/reload. Use focused document tests for cases the current suite misses. Later tickets own the individual control UIs.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 3 — Contextual inspector, navigation and search

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Selecting a block shows the relevant sections, and search takes the user to an applicable field.

```text
Build the compact Style tab structure from the inspector frame. Show selection, breakpoint and state, style search, Type/Layout/Paint/Motion shortcuts, and collapsible sections in one scroll area. Reuse existing functional controls. Apply the inventory's visibility rules to sections, shortcuts and search. Hide empty sections and reveal a collapsed field when a search match is chosen. Lead with layout for containers, type for text and framing for images. Keep Settings and in-canvas content editing available.

Check selection from canvas and Layers, a nested preset child, a hidden descendant, and empty selection. Switch from a heading to an image while searching for a typography control. Verify the right results, keyboard operation, full layer-name discovery and no horizontal overflow at 240 px and in the compact inspector.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 4 — Flex, Grid and child placement

**Model:** GPT-6.2 Astra · High  
**Completion:** Container layout and child placement respond to the selected block’s effective display and parent.

```text
Implement Display and the Flex and Grid families. Flex includes direction, wrap, justify, align items/content and separate column/row gaps. Flex children get grow, shrink, basis, align-self and order. Grid includes columns, rows, automatic tracks, auto-flow, named areas, item alignment and X/Y gaps. Grid children get column, row, area and self-alignment. Show conditional fields where their properties apply. Preserve existing layout values and document child order.

Set a wrapping Flex row with distinct horizontal and vertical gaps. Paste 16px into a gap that previously used rem and measure it. Convert to Grid, define tracks and a named area, and place a child. Move that child between Grid and Flex parents; check available fields, rendered placement, and restoration when moved back. Repeat one change on Mobile and undo it.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 5 — Dimensions, spacing and positioning

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Users can size, space and position the selected box and see the measured result.

```text
Implement width/height, fixed/fluid/intrinsic values, min/max dimensions, aspect ratio, box sizing, overflow X/Y, per-side margin/padding, position, insets, z-index, isolation, float and clear. Show mode-dependent fields only where meaningful. Preserve linked and independent spacing, negative margins, auto and existing custom units. Make the padding target readable; for containers keep it near gap.

Measure a button at fit, fill and fixed width. Set different padding on a card and its button. Exercise min/max and aspect ratio on an image, sticky positioning inside a scrolling parent, and overlapping siblings for stacking. Verify per-axis overflow, a single-side responsive reset and undo after linking unequal values.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 6 — Typography and text flow

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Each text control affects the intended heading, paragraph, label or field.

```text
Implement family, style/weight, size, line height, tracking, color/alpha, alignment, indent/spacing, wrapping, word break, overflow, line clamp, decoration, case, language flow and supported font features. Check the design labels against the control inventory for details such as spacing and font-specific options. Keep semantic heading level in Settings. Apply typography to button labels and input text; show multiline controls only on targets that support them.

Test a long heading, paragraph, button and single-line input. Verify wrapping and clamping on constrained text, keyboard font selection, and an available font feature using a suitable font. Change Mobile type without altering Desktop, then reset, undo and reload. Compare rendered text and computed styles where a glyph difference is subtle.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 7 — Layered fills and image framing

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Each paint layer and the image block’s own crop can be changed independently.

```text
Implement layered solid, gradient and image backgrounds from the reference. Expose color/alpha, gradient angle and stops, or image source, size/fit, position, repeat and attachment according to paint type. Support editing the layer stack in paint order and background blend where applicable. On Image, implement object fit and object position on the media element. Keep the existing image replacement workflow.

Use a transparent gradient over a background image, change a stop and swap layer order. Confirm the result visually and after reload. On an image block, change object position inside a constrained frame and verify its source survives a background edit. Check invalid image input preserves the last valid preview and undo restores the prior layer stack.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 8 — Borders, corners, outlines and visibility

**Model:** GPT-6.2 Sol · Medium  
**Completion:** The selected surface shows the specified edges and compositing, and hidden layers remain editable.

```text
Implement per-side border width/style/color, four independent corner radii, and outline width/style/color/offset. Implement element opacity, blend mode, visibility and breakpoint-specific hiding. Coordinate with the fill controls so background blend, fill alpha and whole-element opacity each affect the correct paint operation. Keep authored outlines independent of editor selection rings.

Style only the bottom border of a button, give it unequal corners and an offset outline. Compare reducing fill alpha with reducing element opacity on a labeled surface. Hide a parent on Desktop, reach its child from Layers, and verify the existing document-wide visibility setting and other breakpoint values survive a local reset. Check the visible rule on Divider.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 9 — Shadows, filters, clipping and masks

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Effects stack in order, and clipping or masking affects the authored block while it remains selectable.

```text
Implement ordered shadows with type, offsets, blur, spread and color/alpha. Support filter and backdrop-filter stacks with type and amount. Implement clip path with shape-specific inputs, including inset sides and rounding. Implement image/gradient mask source, mode, size, repeat and composite. Use the expanded frame to bound the visual controls. Apply effects to the selected block and keep selection affordances reachable.

Stack two shadows, edit one and verify the other survives. Compare filter blur on content with backdrop blur over a patterned background. Verify rounded inset clipping and mask compositing using content where the difference is visible. Test removing an effect, undoing once and reloading with order preserved.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 10 — Ordered 2D and 3D transforms

**Model:** GPT-6.2 Sol · Medium  
**Completion:** A block’s transform order, origin and 3D settings produce the expected geometry.

```text
Implement translate X/Y/Z, scale X/Y, rotate X/Y/Z, skew X/Y, transform origin, perspective, backface visibility and 3D child handling. Reconcile the compact rotate/scale controls with the expanded transform list so changing views preserves order and values. Expose child-related controls on appropriate targets.

Apply translation then rotation to an asymmetric block and reverse their order. Change origin and verify the pivot moves. Use a parent and rotated child to exercise perspective, preserved 3D and backface visibility. Verify the transformed block stays selectable, a sibling stays untouched and undo/reload preserve the exact transform sequence.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 11 — Responsive rules, selector states and queries

**Model:** GPT-6.2 Astra · High  
**Completion:** A user can edit a specific condition, preview it and reset only that override.

```text
Wire the breakpoint target/range, selector state, cascade source, local reset, container name/axis/min/max and preference queries for color scheme and contrast. Follow the editor's actual breakpoint boundaries and display their effective ranges. Use the rule model established earlier. Make the active editing condition clear. Provide state preview while editing and verify the authored selector also activates through real interaction.

Give a button a focus-visible outline on Tablet and verify keyboard focus triggers it. Reset that override and identify the inherited value. Change a descendant style at a container-width threshold while holding viewport width constant. Exercise color-scheme and contrast preferences. Test overlapping conditions, boundary widths, mixed-source controls, undo and reload.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 12 — Transitions, keyframes and reduced motion

**Model:** GPT-6.2 Astra · High  
**Completion:** Transitions respond to real changes and authored animations play with their configured timing.

```text
Implement transition property lists with duration, easing and delay. Implement named animations and the keyframe editor, including duration, delay, easing, iterations, direction, fill mode, play state and reduced-motion behavior. Keep animation identities scoped so editing a block leaves unrelated blocks intact. Use the same preview targets as static style controls.

Create an opacity transition associated with a selector state and trigger it through a real interaction. Create a multi-stop animation, edit its middle keyframe, pause/resume and verify its fill behavior. Emulate reduced motion and verify the configured behavior, then restore normal motion. Check duplicate, undo, redo and reload.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 13 — Advanced controls and custom declarations

**Model:** GPT-6.2 Sol · Medium  
**Completion:** Advanced properties work in the preview and coexist predictably with visual controls.

```text
Implement cursor, pointer events, text selection, resize, touch action, scroll snap and scroll behavior. Support adding, editing and removing a custom property/value declaration for properties outside the visual controls. Define how existing custom values are shown and how conflicts with visual properties resolve, using the shared cascade. Validate a declaration before applying it and keep authored CSS scoped to the intended preview node and condition.

Test cursor on a button, non-interactive content with pointer events disabled, resize on a supported box, and scroll behavior and snapping on a scrolling container with suitable children. Add a supported declaration, submit an invalid edit and confirm the previous value survives. Exercise keyboard editing, a breakpoint override, local reset and reload. Verify editor navigation remains usable.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Reuse existing controls and document operations. Verify applicable changes through the normal editor, including undo, redo and reload. Run focused tests, lint and typecheck; report results and gaps. Keep work local. Commit, push or create GitHub issues only if requested.
```

## Ticket 14 — Figma coverage and end-to-end acceptance

**Model:** GPT-6.2 Astra · High  
**Completion:** Every reference control has a verified preview effect or an explicitly reported gap.

```text
Audit the compact inspector and expanded reference directly against docs/specs/figma-block-style-controls.md and the finished editor. Exercise each inventory row on a supported target and check its conditional visibility. Record block, action, expected result, observed result and verification method. Where effects depend on focus, scrolling, motion, container size or preferences, trigger that condition. Inspect computed style as well as the visible preview when helpful.

Cover all 17 block types, composed presets and a previously saved page with custom styles. Exercise canvas and Layers selection, Desktop/Tablet/Mobile, full and compact inspector, keyboard navigation and 240 px width. Check one undo step for a continuous gesture, redo, autosave and reload. Compare the UI with both frames, including empty and expanded states. Fix reproducible in-scope defects and rerun affected checks. Run available document and browser suites, lint, typecheck and production build. Report coverage, fixes and anything unverified; leave incomplete items open.

Figma references for this ticket
Contextual inspector: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223
Expanded style settings: https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264

Read AGENTS.md and GLOSSARY.md and inspect git status. Read docs/specs/figma-block-style-controls.md and the relevant Next.js guide in node_modules/next/dist/docs/ before editing code. Keep work local. Commit, push or create GitHub issues only if requested.
```
