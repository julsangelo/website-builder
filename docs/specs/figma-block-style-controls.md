# Forma editor · Style tab implementation reference

Use this reference when exposing a Style control, choosing its Preview target, or deciding what to test. The contextual frame defines the inspector, including content below its scroll boundary. The expanded frame shows conditional editors for different selections and states. Instrument Serif, 76 px, the gradient stops, the Tablet range and “Fade in” are examples. Opening the inspector must preserve the selected node’s existing values. [Contextual inspector](https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=109-2223) · [Expanded style settings](https://www.figma.com/design/EDwXuP4IRZfuH1DBJ1SceB/Untitled?node-id=111-4264)

**Evidence.** Repository inspection at `644cc8b` on `main`, one commit ahead of `origin/main`, initially clean. Both Figma frames, their layer hierarchies and rendered screenshots were inspected. Implementation findings below come from source. No editor browser session or test suite was run for this planning ticket. Acceptance checks describe future observations. Ticket numbers refer to the [local implementation tickets](figma-block-style-tickets.md).

## From an insertion or save to the Preview

Quick Insert and canvas drop converge on the block/preset insertion path in `BuilderEditor`. A block calls `createBlock`. A section preset calls `buildSection`, which creates the Section and template children, calls `nestPresetContent` to group them, then `materializePresetElements` to turn implicit parts into nodes. One insert operation carries the root and its descendants. Artboard traverses `rootIds`, and `PreviewNode` traverses `childIds` in order. Canvas selection and Layers select the same node ID. A display name such as “Feature card” describes a layer whose stored type can be Box. [Insertion and rendering](../../src/app/prototype/builder/builder-prototype.tsx) · [Preset construction](../../src/lib/builder-presets.ts) · [Document operations](../../src/lib/builder-document.ts)

| Inserted section preset | Result worth selecting in Layers |
|---|---|
| Hero / Content + media | Grid Section with a Content Stack and sibling Image. Eyebrow, Heading and description are children of the Stack. Hero also has a CTA Button. The Tablet rule changes the Section’s columns. |
| Navigation | Flex Section containing Logo Text, Links Box with individual Text nodes, and an action Button. |
| Feature grid / Card collection | Section heading with a sibling description or “View all work” Button. Grid contains card Boxes. Each has its own number Text or Image, and Heading, Text or action Button according to the source content. |
| Gallery / Stats | Grid with four Image nodes, or three stat Boxes each with a value Heading and caption Text. |
| Testimonials | Heading and quote Box with separate quote Text and attribution Text. |
| FAQ | Heading and Questions Box containing question Boxes. Each question wraps its trigger Text in `details > summary` and renders the answer Text under `details` when a visible trigger exists. |
| CTA | Heading, description Text and Button directly under the Section. |
| Contact | Eyebrow, Heading, contact Text and form Box. Inside are Heading, Text, three single-line Input nodes and a Button. The “Message field” also renders an input. Input is available here despite its absence from the standalone Quick Insert list. |
| Footer | Footer navigation Box owns its Heading, Text and Links Box. The sample legal-links string also expands into individually selectable Text children of a separate Box. |

**Saved pages.** `loadEditorSave` reads version 3 directly. Version 1 merges saved values over defaults, converts an old nested Section into a Box with Section appearance, recovers preset metadata and nests recognized children. Version 2 materializes recognized children of known root section presets. Version 1 then passes through that same version 2 step. Pre-versioned saves rebuild inserted sections and standalone blocks before both migrations. A standalone Card, Form or Navigation can therefore survive as one node, just as a fresh standalone block can. Preserve its existing ID, values, Mobile overrides and content. Decorative sample markup inside it has no layer ID. [Save loading and migration](../../src/lib/builder-storage.ts)

## Selection and rendered targets

Read this table together with the family checks below. **Frame** means the selected node’s `div[data-node-id]`. **Surface** means the visible authored box identified in the second column. **Text target** means the element carrying the displayed glyphs. Today the frame also holds editor selection and move controls. Ticket 2 owns separating authored paint, clipping, hit testing and motion from that chrome. Keep an independently reachable Layers selection for hidden blocks.

| Selected block | Surface in the current Preview | Text target for typography | Can arrange document children? |
|---|---|---|---|
| Section | Frame, including a preset Section | Plain Section’s two owned `p` elements. Preset copy belongs to its children. | Yes, top-level only |
| Box | Frame, including `preset-card`, `preset-quote`, `preset-stat`, `preset-form`, links and footer groups. Plain Box also draws a fixed illustrative Card inside. | Plain Box’s body `p` when present. Migrated Section appearance renders title/body paragraphs. Composed Box with child copy has no parent type editor. | Yes, subject to FAQ exception below |
| Stack | Frame. Plain Stack also draws a sample Card above its document children. | Plain Stack’s title/body spans when present. Split Content Stack delegates copy to child nodes. | Yes, initially column Flex |
| Grid | Frame | None | Yes, initially Grid |
| Heading | Frame | Its `h1`–`h6`. Hero defaults to `h1`, other headings to `h2`. Level remains in Settings. | No |
| Text | Frame | Its `p`, or the eyebrow’s block-level `span` | No |
| Image | Frame surrounding `[data-image-surface]` | None. Framing acts on its actual `img` once a source exists. | No |
| Button | Ordinary and preset Button’s styled label `span`. Hero CTA paints the frame. | Label `span` in all three cases. Inline label editing uses a temporary single-line input. | No |
| Divider | Inner `[data-slot=separator]`, the visible rule | None | No |
| Card | Standalone inner `div[data-slot=card]`. Inserted card uses the Box row. | Standalone title, description and CTA spans (one node). Inserted card heading is a separate Heading. | Standalone no, composed Box yes |
| Quote | Standalone inner Card. Preset quote uses the Box row. | Standalone body and attribution paragraphs. Preset has two Text nodes. | Standalone no, composed Box yes |
| Stat | Standalone inner Card. Preset stat uses the Box row. | Standalone value and caption paragraphs. Preset uses Heading and Text. | Standalone no, composed Box yes |
| Accordion | Standalone `[data-slot=accordion]`. Preset uses Questions and Question Boxes. | Standalone owned first trigger span and first answer paragraph. Second item is fixed sample copy. Preset question and answer are separate Text nodes. | Standalone no. Questions Box yes. Question’s disclosure markup governs its internal layout. |
| Form | Standalone inner Card. Contact’s form uses the Box row. | Standalone title, description and action spans. Three sample inputs have no node IDs. Contact’s real fields each use the Input row. | Standalone no, composed Box yes |
| Navigation | Standalone inner Card. Navigation preset’s outer surface is a Section. | Standalone brand and CTA spans. Three hard-coded link labels have no selection. Preset selects its own Logo, link Text or Button. | Standalone no, preset Section and Links Box yes |
| Footer | Standalone inner Card. Preset uses Section and footer/navigation and links Boxes. | Standalone brand and copyright spans. Preset selects individual Heading/Text nodes. | Standalone no, composed containers yes |
| Input | Actual `input[data-slot=input]` inside frame | Field value and placeholder on the native single-line input. Today only surface properties are passed directly to it. | No |

**Targeting decisions.** Position, margins, stacking, item placement and layout footprint belong to the frame that participates in the parent flow. Apply box sizing constraints so the measured surface follows that footprint. Apply inner padding, paint, borders, effects and whole-element motion to the visible surface. For ordinary Buttons the span must fill the intended frame size and receive the padding. For Divider inspect the separator itself. For Heading/Text keep glyph styling on the inner text element and box styling on its frame. Apply container display, tracks and gap to the element whose direct children are the selectable items. A node can be both a container and an item in its own parent. Preserve authored sibling order when changing visual order. Apply item controls only when the selected frame is an in-flow direct Flex/Grid item. A root, an absolutely positioned child or a Text node behind a disclosure’s `summary` wrapper does not qualify. For the special Question Box keep child arrangement unavailable while `details` owns flow.

**Text decisions.** Use owned text fields on a surviving single-block composite as a group, preserving existing relative styles for properties the user has not set. Fixed sample descendants and editor overlays are outside that group. In a composed preset select the individual child. Offer basic type, color, alignment, indent/word spacing, decoration, case, language direction, font features and supported single-line overflow on Input. Omit wrapping, word breaking and line clamp there. Apply ellipsis to constrained, unfocused input text and preserve native caret scrolling while editing. On a display Button the label may wrap or clamp when the label box has width. Its inline edit control remains single-line. [Preview text](../../src/app/prototype/builder/preview-content.tsx) · [Image and placeholder](../../src/app/prototype/builder/preview-image.tsx)

## Implementation baseline

- **Inspector.** Selection name, device, hidden-ancestor message, one scroll area, collapsible sticky sections, keyboard-accessible names and Settings for Heading/Input exist. Heading/Text lead with Text, Image leads with Framing. `Inspector` explicitly skips Layout for Text. `ownsSurface` hides Appearance on Heading/Text unless a stored surface property other than opacity/blend exists. Both gates leave fresh text boxes underserved. `ownsText` omits Input. The new applicability rules supersede the older test that expects plain Text to hide Appearance. [Inspector](../../src/app/prototype/builder/builder-prototype.tsx) · [Inspector fields](../../src/app/prototype/builder/style-inspector-controls.tsx)
- **Layout.** Common and Advanced controls write CSS values. Advanced accepts custom Grid tracks, a gap shorthand, shorthand inset and overflow. Margin/padding side editors serialize one shorthand. The preview applies layout to the frame, even when padding needs to land on an inner visible surface. Per-side edits and per-side responsive resets are separate capabilities. [Layout inspector](../../src/app/prototype/builder/layout-inspector.tsx)
- **Type and paint.** `splitTypographyStyles` routes its allowlist to owned text. `splitAppearanceStyles` extracts nine surface properties plus object fit/position. Remaining values generally reach the frame, which can be the wrong element for a newly introduced field. A stored CSS string alone is insufficient evidence of an editable control. Existing background-image normalization accepts one URL or none. The color fields accept CSS colors, including alpha, through exact input. [Typography inspector](../../src/app/prototype/builder/typography-inspector.tsx) · [Appearance inspector](../../src/app/prototype/builder/appearance-inspector.tsx)
- **Scope and history.** For a property, `resolveStyles` layers appearance defaults, base, Tablet and Mobile as applicable. `resolveStyleProperty` reports source and reset destination. Renderer classes supply additional defaults. `node.updateStyle` and `node.resetStyle` act on a node/breakpoint, and `node.setVisibility` acts document-wide. Input gestures can share one undo entry. Storage accepts scalar style maps. There is no rule identity for selector state, query or animation definition. [Document model](../../src/lib/builder-document.ts) · [Storage](../../src/lib/builder-storage.ts)
- **Browser evidence available for later tickets.** Existing Playwright scenarios exercise layout, a Button inside a card, image framing, typography, custom saved styles, responsive reset/history and narrow inspector behavior. They are source references, not observed passes in this audit. Ticket 14 should record observed element, action, result and method at full, compact and 240 px widths. [Editor release scenarios](../../tests/editor-release.spec.ts) · [Preview scenarios](../../tests/preview-inline-editing.spec.ts)

## Document and Preview contract (ticket 2)

- A node owns its declarations. The original `styles.base/tablet/mobile` maps are its unconditional rules. Optional `rules` entries identify a breakpoint and a `when` object containing a selector state, scheme, contrast, or ancestor container ID with a logical axis and inclusive CSS-pixel bounds. Omitted conditions are unrestricted. Field order in `when` has no significance. Saves reject duplicate identities.
- Resolution starts with appearance defaults and visits Base, Tablet and Mobile through the active breakpoint. Within each layer it applies unconditional declarations, matching default-state rules, then matching selector-state rules. Within each state group, more query conditions win. Equally specific rules retain saved order and the last declaration wins. Updating a rule keeps its position. Reset deletes only named properties in that exact scope. A field's reset destination is the effective value after excluding just that declaration, even if another matching rule already overrides it.
- An ordered property accepts its existing CSS scalar or an array of CSS entries. Transforms and filters join with spaces. Paints, shadows, masks and transitions join with commas. Array order survives save and reload. Each node owns its named keyframes, with increasing percentage stops from 0 through 100. Duplicating a subtree copies definitions and rebinds container IDs inside the copy.
- `previewStyles` routes the resolved properties. Layout footprint, child arrangement and item placement go on the direct frame. Surface paint, padding, clipping and motion go on the painted element. Owned glyphs receive typography and the actual image receives object fit and position. Selection outlines and move, image and link controls render in an artboard overlay outside the authored tree.

## Family ownership and acceptance checks

Each check starts from a selected layer in the editor. Use the block table for the exact surface or text element. Check computed style on that element and measure or exercise the visible effect. Ticket 2 supplies shared target and scope resolution to every family. Ticket 3 applies the same applicability predicate to sections, shortcuts and search. Ticket 14 repeats the checks through canvas and Layers, with undo, redo and reload.

| Owning ticket and family | Selection, condition and target | Positive check | Negative or isolation check |
|---|---|---|---|
| 2 · Storage and resolution | Selected node ID, target role, breakpoint, selector and query. Inspector and Preview read the same resolved declaration. | Open an older Card with a custom base value and Mobile override. Change and locally reset Mobile, undo, redo, duplicate and reload. Inspect both values and sources. | Editing the duplicate leaves the original and its keyframes intact. Selecting a node makes no document edit. |
| 3 · Inspector navigation | Any selection, including a hidden layer. Pinned scope/search and applicable shortcuts navigate one scroll area. Empty selection shows a selection prompt. | Keyboard-search for tracking on a nested Heading, open its collapsed section and focus the field. Read its full long name at 240 px. | Switch to Image during search. Type-only matches disappear, an empty shortcut disappears, and the inspector stays within its width. |
| 4 · Display and child arrangement | Selected node sets its frame display. Only a qualifying container with effective Flex/Grid display exposes its matching child-arrangement fields. | On a Stack, wrap a row with unequal gaps, paste 16px over rem, then use explicit and implicit Grid tracks/areas. Measure real children on both axes. | A Heading can change its box display without gaining child arrangement. Switching to block hides Flex/Grid fields and preserves inactive values. |
| 4 · Child overrides | Selected direct item frame, conditioned on its actual parent’s resolved display at this breakpoint. | Change grow/basis/order under Flex, move the same child to Grid, set row/column/area and self alignment, then move it back. | Check the other child’s values, Layers order and restored Flex values. Root Section and FAQ summary content have no spurious placement editor. |
| 5 · Size, spacing, overflow | Frame footprint, visible surface padding/overflow. Include Text. Height Fill requires a definite containing height. | Measure visible Button at Fit, Fill and fixed width. Give parent card and Button different padding. Test Image ratio with min/max, then overflow each axis on a constrained Box. | Reset one Mobile margin side and undo linking unequal sides. Other sides, Desktop and nested Heading padding survive. |
| 5 · Position and stacking | Selected frame. Insets require non-static position. z-index also applies to Flex/Grid items. Float/clear require ordinary flow where they have an effect. | Pin a sticky Box to the top of a scrolling parent. Overlap siblings and change z-index, then isolate their parent. Float a normal-flow sibling and clear the next. | Scroll outside the sticky parent and check its boundary. Hide inactive offsets for static position and float/clear for Flex/Grid items. |
| 6 · Type and flow | Owned text element(s) in the block table. Multiline fields require a wrappable text box. Font-specific fields require a supporting face. | On long, constrained Heading/Text/Button, check font metrics, wrapping, clamp, ellipsis and a supported font feature. Change Input value/placeholder styling and focus the field. | Card surface selection leaves its child Heading alone. Image gets no typography. Input keeps its caret and has no multiline controls. |
| 7 · Fills and background blend | Selected visible surface including text boxes. Layer type gates gradient, image and solid editors. Background blend acts within its background stack. | Put a two-stop transparent gradient over an image. Move a stop, rotate gradient, reorder layers and change blend against the lower layer. | Label remains opaque. Invalid background URL preserves the last valid layer and Image content source. |
| 7 · Replaced content | Image only. Apply fit/position to the rendered img inside the clipped media frame. | Use a real asymmetric image and a fixed, differently proportioned frame. Compare Cover/Contain and move its crop to a corner. | Frame dimensions and background stay fixed. A Box with an image fill has no object-fit editor. |
| 8 · Borders, corners and outline | Visible surface or Divider rule. Chosen sides/corners only. Outline may be scoped to keyboard focus. | Give a Button a bottom-only dashed border, four unequal radii and offset outline. Verify the visible separator takes the Divider edit. | Other edges and editor selection ring remain independently observable when selecting/deselecting. |
| 8 · Opacity, blend and hiding | Surface subtree composites as one element. CSS visibility affects the authored subtree. Breakpoint hide removes frame footprint for that device. | Lower opacity on a labeled Box, blend against a colored sibling, then hide its parent on Desktop and select its child via Layers. | Fill alpha affects only paint. CSS hidden retains space. Tablet and document-wide Layers visibility survive a local Desktop reset. |
| 9 · Effects | Selected surface. Blur on filter processes its own content. Backdrop filter needs visible material behind a translucent surface. | Stack outer/inset shadows, edit one, reorder filters, and compare blur on text with backdrop blur on a patterned area. | Remove one entry, undo and reload. Neighbor’s computed effects and other entries stay intact. |
| 9 · Clipping and masking | Surface and its contents. Show inset offsets/round only for Inset. Composite needs overlapping masks. | Clip an asymmetric card with unequal insets and rounding. Overlap two image/gradient masks and switch add/intersect. | Hit the selected layer from Layers even when the visual result is fully masked. Sibling stays visible. |
| 10 · Transforms | Selected authored surface/box with children carried along. Perspective and 3D children apply on a parent with transformable descendants. | Transform an asymmetric Box, reverse translate/rotate order, change pivot. Rotate its child past 90° under perspective and compare backface/preserve-3D. | Switch between compact and expanded editors and compare the ordered sequence. Sibling’s geometry stays fixed. |
| 11 · Breakpoint, state and queries | Scope edits to the chosen node and authored target. Test actual selector interaction, ancestor container dimensions and user preferences. | Tab to a Button with a Tablet focus-visible outline. At constant viewport width, resize a named ancestor past the query limits. Emulate scheme and contrast. | Focus by pointer, resize an unrelated container and clear just the local declaration. Confirm inherited source under each condition. |
| 12 · Transitions | Selected target of an animatable property under a real old/new value change. | Add separate opacity and transform transitions with different delay/duration. Hover and sample intermediate computed values. | No transition on untouched sibling. Removing one entry leaves the other operative. |
| 12 · Keyframes and reduced motion | Selected authored target with a named animation. Playback and preference apply to this binding. | Change a middle keyframe, pause/resume, inspect end fill and repeat count. Emulate reduced motion and restore normal preference. | Changing a duplicated node’s animation leaves the source animation intact. Reduced motion on one binding preserves unrelated static styles. |
| 13 · Interaction and scrolling | Cursor/pointer events/touch action on authored hit surface, user select on its content. Resize on resizable overflow boxes. Scroll snap/behavior on the scrollport. | Check pointer cursor and keyboard selection, drag a resize handle, scroll to a snap-aligned child, then trigger a smooth programmatic scroll. | Pointer-events none still permits selection in Layers. Resize stays unavailable on unsupported surfaces. Ordinary wheel motion alone cannot establish smooth scroll behavior. |
| 13 · Custom declaration | Selected authored surface within current scope. A supported CSS property/value outside the visual editors. | Add, edit and remove a supported declaration. Inspect computed value, undo the removal and reload. | Invalid values preserve the last valid declaration. A custom declaration cannot silently replace a visual field or style the surrounding editor. |

### Design decisions for interactions the frames leave open

The choices here and in the final crosswalk are proposals. Keep existing valid custom values readable and round-trippable. Every conditional field follows the effective value at the active scope. Hiding a field preserves its stored value. Opening an empty-state editor or choosing a scope creates no rule until the first committed edit.

- **Scope.** Use the canvas width in CSS pixels. Mobile is below 510, Tablet is 510 through 768 inclusive, Desktop is above 768. Present the range as read-only. Check 509/510 and 768/769. Within a breakpoint apply matching default rules before matching selector-state rules, unconditioned before conditioned within each state, then more matching query conditions before equally specific ties resolved in saved order (last wins). Apply the breakpoint layers widest to narrowest after renderer defaults. A reset removes just the active property and scope. Compound fields report individual sources. Scope badges and selectors reflect the same active rule.
- **Breakpoint hiding.** Store an explicit hide flag per device, independent of the cascading display value and document-wide visibility. Hide on Desktop matches the Desktop range alone. Restore the previous effective display when cleared. A globally hidden ancestor still suppresses its descendants.
- **Conditional rules.** Start with Default, Hover, Active, Focus and Focus visible. Offer focus states on authored focusable targets and have the preview exercise actual keyboard focus on the Button or Input, distinct from the editor wrapper’s selection focus. Container chooses none or an eligible ancestor by ID/name. Define the container name and containment axis on that ancestor and evaluate inclusive min/max on the descendant rule. Use `inline-size` or `size` containment and make the measured axis explicit. “System” leaves color scheme unrestricted, light/dark constrain it. Contrast choices are unrestricted, more and less. Combine active query conditions with AND.
- **Order and empty states.** Add/remove/reorder paints, effects, transforms and transition entries without replacing the others. Show first paint/shadow uppermost and preserve filter/transform function order. Provide keyboard move controls. Compact rotate edits Z and compact scale edits X and Y together. For mixed axes or repeated operations show “Mixed” or an ordered-entry chooser. Edit an existing entry in place or append a missing one on commit. Resetting one entry leaves unrelated entries in order.
- **Text ambiguities.** Interpret “Indent / spacing” as first-line indent and word spacing, measured independently of tracking and box margin. Interpret “Language flow” as inherited/LTR/RTL text direction. Offer kerning Auto/On/Off and only supported font features for the selected face. Offer single-line Clip/Ellipsis with a width constraint and multiline clamp as None or a positive line count. Apply the necessary overflow/wrapping styles to the text element. Clearing clamp restores the independent flow settings.
- **Motion.** The Motion plus offers Transition or Keyframe animation. “Add property” appends one transition. “Edit keyframes” opens the selected definition with editable percentage stops, endpoint values and an ordered timeline. Validate 0–100%, allow insert/edit/remove of intermediate stops and preserve endpoints. Store names per node or allocate an independent identity on duplication. Reduced motion offers “Disable animation” or “Keep animation” under the reduced-motion preference. Choosing a name alone does not replace static styles.
- **Custom CSS.** Compact Custom CSS and expanded Property/Value edit the same scoped declaration list. Accept one supported declaration per row, including valid custom properties. Validate property and value before committing. For collisions with a visual property or its shorthand, direct the user to the visual field. Preserve existing imported values until explicitly edited. Check scrolling with suitable snap-aligned children supplied by fixture or custom declarations. The frames request a scroll-snap control on the scrollport.

## Row-by-row check against both frames

Read across to find the same control under either label. A dash means that frame has no corresponding row. The expanded column follows its four columns from top to bottom. Compact-only rows sit beside their related family. Each section inherits the selected target, condition and positive/negative checks in the family table.

**Status** describes the editor at the inspected commit. **Working** means the UI, saved value and target can be traced for the indicated case. **Partial** identifies the usable part and the gap. **Missing** means there is no corresponding authoring control. **Unverified** marks runtime behavior that source alone does not establish. All statuses are code inspection unless a browser observation is explicitly identified. Proposed options and mappings below resolve unspecified menus, labels and actions. They do not introduce additional visual-control families.

### Inspector shell · ticket 3

| Contextual row | Expanded row | Current status and proposed behavior |
|---|---|---|
| Style / Settings | — | Working. Keep tabs and preserve semantic heading level and Input placeholder in Settings. |
| More properties (…) | — | Missing. Open a keyboard-accessible section navigation menu for this selection. |
| Editing styles · Desktop · Default | Target / Selector state | Partial. Layer name and canvas device exist. Add active state and let badges open the corresponding scope controls (ticket 11). |
| Search styles | — | Missing. Match applicable labels and aliases, reveal collapsed result and focus it. Display an empty result for a query with no match. |
| Type / Layout / Paint / Motion | — | Missing. Jump to the first applicable section, omit destinations without fields. |
| Pinned controls / scrollable property groups | Layout / Type & paint / Appearance / Motion & rules | Partial. One scroll area and collapsible sections exist. Keep scope and search pinned. Lead with type on text, layout on containers and framing on Image. Expanded column headings and reading-key badges describe the reference. |

### Layout · tickets 4 and 5

| Contextual row | Expanded row | Current status and proposed behavior |
|---|---|---|
| Layout & size · Display | Flex layout / Grid layout · Display | Partial. Advanced Display exists for containers. Expose box display on leaves including Heading/Text. Offer block, inline, inline-block, Flex/inline-flex, Grid/inline-grid and none where meaningful. Child layout requires document children or an arrangeable container. |
| — | Flex · Direction | Working. Row, column and their reverse orders on Flex containers. |
| — | Flex · Wrap | Working. No wrap, wrap, wrap-reverse. This wraps items. Typography Wrap governs glyphs. |
| — | Flex · Justify | Working. Main-axis justify-content, including start/center/end and space-between/around/evenly. |
| — | Flex · Align items | Working. Cross-axis start, center, end, stretch, baseline and normal. |
| — | Flex · Align content | Missing. Offer normal, start/center/end, stretch and space distributions when multi-line wrapping is enabled. Exercise with extra cross-axis space. |
| — | Flex · Column gap / Row gap | Partial. One shorthand gap editor accepts CSS and explicit pasted units. Expose two independent lengths and retain the other axis on edit/reset. |
| — | Child overrides · Grow / shrink | Missing. Two independent nonnegative factors on the Flex item. |
| — | Child overrides · Basis | Missing. Auto, content or valid nonnegative length/percentage. |
| — | Child overrides · Align self | Missing. Auto, start, end, center, stretch, baseline. |
| — | Child overrides · Order | Missing. Signed integer on the item. Keep the tree order. |
| — | Grid · Columns | Working. Count presets and exact grid-template-columns, including repeat/minmax. |
| — | Grid · Rows | Working. Exact grid-template-rows in Advanced. |
| — | Grid · Auto tracks | Missing. Edit implicit column and row track sizes separately. Verify by overflowing the explicit tracks. |
| — | Grid · Auto flow | Missing. Row/column, optionally dense. |
| — | Grid · Areas | Missing. Accept a row per template line, dots for empty cells. Validate equal row width and rectangular named areas before commit. |
| — | Grid · Justify items | Missing. Inline-axis start, center, end, stretch or normal. Existing justify-content distributes tracks. |
| — | Grid · Align items | Working. Grid align-items on the container. |
| — | Grid · Gaps X / Y | Partial. Same column/row gap values as Flex, with X = column and Y = row in the illustrated horizontal writing mode. |
| — | Grid item · Column | Missing. Start/end line, named line, auto or span on the direct item. |
| — | Grid item · Row | Missing. Same line/span syntax on the row axis. |
| — | Grid item · Area | Missing. Choose a valid named parent area or auto. Entering an area replaces conflicting explicit lines in that scope in one undo step. |
| — | Grid item · Self alignment | Missing. Two axes, justify-self and align-self. Auto, start, center, end or stretch for each. |
| Width / Height | Size & spacing · Width / Height | Partial. Frame sizing supports Fixed, Fill, Fit and exact CSS including auto. Text UI omitted. Preserve fluid lengths and intrinsic sizing. Offer Fit only with intrinsic content and Height Fill only with a definite containing block. Verify inner Button size as well as frame. |
| Min width / Max width | Min / max W | Partial. Exact fields on existing Layout targets. Include Text. Unset min/max clears the local constraint. |
| Min height / Max height | Min / max H | Partial. Same as width on block axis. |
| Aspect ratio | Aspect ratio | Missing. Auto or a positive width/height ratio. Exercise with one auto dimension. |
| Box sizing | Box sizing | Missing. Border-box or content-box. Measure a fixed width with padding and border. |
| Overflow X / Overflow Y | Overflow X / Y | Partial. One overflow select. Offer visible, hidden, clip, auto or scroll separately. Inspect computed axes together because CSS can couple them. |
| Spacing · Margin (top/right/bottom/left) | Per-side · Margin T / R and Margin B / L | Partial. Signed sides, linking and raw shorthand including auto exist. Add independent scoped resets and Text coverage. Keep side order when switching views. |
| Spacing · Padding (top/right/bottom/left) | Per-side · Padding T / R and Padding B / L | Partial. Linked/separate nonnegative lengths exist on frame. Route inner padding to surface, expose on Text and retain per-side sources. |
| Position & stacking · Position | Position & stacking · Position | Partial. Relative/absolute picker. Offer static, relative, absolute, fixed and sticky. Preview fixed positioning relative to the preview viewport. |
| Top / Right and Bottom / Left | Top / right and Bottom / left | Partial. Shorthand inset exists. Edit four signed lengths/percentages or auto individually on positioned frames. |
| Z-index | Z-index | Partial. Exact integer/auto exists. Gate by positioned or Flex/Grid item, include Text. |
| — | Isolation | Missing. Auto/isolate on the frame’s stacking context. |
| — | Float / clear | Missing. Float none/left/right, clear none/left/right/both. Gate to relevant normal-flow boxes. |

### Type and paint · tickets 6–8

For existing type controls, **Working** below refers to owned Heading/Text and other text routed through `splitTypographyStyles`. All such rows are **Missing on Input**. Verify alignment or clamp on a width-constrained label box. Existing standalone composites style only the owned fields listed above.

| Contextual row | Expanded row | Current status and proposed behavior |
|---|---|---|
| Typography · Font | Typography · Family | Working. Searchable family picker, sample and custom font stack. Preserve the saved family. |
| Weight | Style / weight | Working. Named weights, exact weight and style including italic/oblique through Advanced. Use faces available in the chosen family. |
| Font size | Size | Working. Numeric amount/unit or CSS size expression. |
| Line height | Line height | Working. Unitless multiple, length, percent or normal. |
| Letter spacing | Tracking | Working. Exact CSS letter-spacing including negative lengths. |
| Text color swatch/value | Color | Partial. Picker and exact CSS color available. Pair the color with editable alpha. Verify translucent glyphs over an opaque background. |
| Alignment | Align | Working. Left, center, right, justify and advanced exact alignment. |
| — | Indent / spacing | Missing. Separate text-indent and word-spacing per the text decision above. |
| Wrap | Text flow & features · Wrap | Partial. White-space wrap/preserve/no-wrap choices exist. Add Balance on multiline text, preserving authored breaks where appropriate. |
| Word break | Word break | Missing. Normal, break-all or keep-all. Verify a constrained long word on the text target. |
| — | Overflow | Missing. Clip or ellipsis on constrained text. Distinct from box overflow X/Y. |
| Line clamp | Line clamp | Missing. None or positive line count on multiline target. |
| Decoration | Decoration | Working. None, underline, overline or line-through. |
| Case | Case | Working. Original, uppercase, lowercase or capitalize. |
| — | Language flow | Missing. Inherit, LTR or RTL. Check direction with mixed-script text. |
| — | Font features | Missing. Gate choices by supported features. Verify kerning with a suitable face and inspect computed font-kerning. |
| Fills · + / No background fills | Fills & backgrounds · + / ordered layers | Partial. A single color and decoded URL can coexist. Add a layer menu, individual removal and reordering. Clearing the last authored layer restores the empty state. |
| — | Gradient · Type / gradient preview | Missing. Choose solid, linear gradient or image. Select a stop on the preview to edit it. |
| — | Angle | Missing. Rotate the linear gradient in degrees. |
| — | Stop 1 / Stop 2 | Missing. Edit position and color/alpha for each stop. Start a new gradient with two stops and allow add/remove above that minimum. |
| — | Image · Source | Partial. One validated URL/path exists. Bind source to the selected background layer. |
| — | Size / fit | Missing. Auto, cover, contain or explicit background size on the active image layer. |
| — | Position | Missing. Background anchors or an exact X/Y position on the layer. |
| — | Repeat | Missing. No-repeat, repeat, repeat-x or repeat-y per layer. |
| — | Attachment | Missing. Scroll, local or fixed per layer. |
| — | Solid paint · Color / alpha | Partial. Picker, transparent and exact CSS colors exist. Make alpha independently editable on the selected paint. |
| Borders & outline · + / No borders or outline | Border & outline · + / Sides | Partial. Uniform border editor exists. Offer border or outline on add. Select all or individual top/right/bottom/left edges. Remove the last entry to restore the empty state. |
| — | Border · Width / style | Partial. Uniform width and standard border styles exist. Write and reset the chosen edges independently. |
| — | Border · Color | Partial. Existing picker/exact color for uniform border. Target selected edge(s). |
| Appearance · Corner radius | Independent corners · Top left / right and Bottom R / L | Working for eligible surfaces, partial across blocks. Existing linked and four-corner editing follows TL/TR/BR/BL. Expose on fresh Heading/Text. |
| — | Outline · Width / style | Missing. Choose nonnegative width and CSS outline style on the visible surface. |
| — | Outline · Offset | Missing. Accept a signed length. |
| — | Outline · Color | Missing. CSS color with alpha, independent of border and selection ring. |

### Appearance · tickets 7–10

| Contextual row | Expanded row | Current status and proposed behavior |
|---|---|---|
| Appearance · Opacity | Appearance · Opacity | Partial. Surface opacity slider/percent/exact value. Fresh text boxes lack the control and some frame surfaces include chrome. Apply to the whole authored element. |
| Blend | Blend mode | Partial. Advanced mix-blend-mode picker for eligible surfaces. Include fresh text boxes and verify backdrop interaction. |
| Hide on Desktop | — | Missing. Device-local footprint toggle per the hiding decision above. Existing Layers eye changes document visibility and display none cascades. |
| — | Visibility | Missing. Visible/hidden on the authored subtree, retaining its footprint. Both visibility controls stay editable in Layers. |
| — | Background blend | Missing. Choose a background-blend-mode for the active paint against lower paints/base color. Keep separate from whole-element blend. Ticket 7. |
| — | Replaced content · Object fit | Working. Image only. Cover, contain, fill, none, scale-down on the real img. Framing and replacement workflow share the value. Ticket 7. |
| — | Object position | Working. Nine anchors and exact CSS position on the img. Placeholder has no img to crop. Ticket 7. |
| Effects · + / No shadows, filters, or masks | Shadows & filters · + | Partial. Shadow presets and raw box-shadow exist. Add an entry menu for shadow, filter, backdrop filter, clip or mask and show only its applicable fields. |
| — | Drop shadow · Type | Partial. Raw box-shadow can encode outer/inset. Expose an ordered shadow editor. |
| — | X / Y | Partial. Signed offsets in raw shadow string. Provide component fields per entry. |
| — | Blur / spread | Partial. Raw string accepts blur/spread. Separate nonnegative blur and signed spread. |
| — | Color | Partial. Color/alpha in raw shadow. Edit each shadow’s color independently. |
| — | Backdrop filter · Type / Amount | Missing. Offer blur with nonnegative length and saturate with nonnegative percentage, applied to the backdrop. |
| — | Other filter controls · Filter / Amount / Add another filter | Missing. Same typed operations on element content. Append multiple filters and retain evaluation order. |
| — | Clipping & masking · Clip path | Missing. Start with None/Inset. Choosing Inset opens its geometry editor. |
| — | Insets | Missing. Four offsets in top/right/bottom/left order. |
| — | Round | Missing. Inset corner radius as a valid nonnegative radius. |
| — | Mask source | Missing. None, image or linear gradient. Reuse source/stop editing and allow multiple sources for composite. |
| — | Mask mode | Missing. Match-source, alpha or luminance per mask. |
| — | Size / repeat | Missing. Auto/cover/contain or explicit size, and no-repeat/repeat/repeat-x/repeat-y. |
| — | Composite | Missing. Add, subtract, intersect or exclude the active mask against the layers below. Verify two overlapping masks. |
| Transform · Translate X / Translate Y | 2D & 3D transforms · Translate X / Y | Missing. Length or percentage on X/Y in one ordered translate entry. |
| — | Translate Z | Missing. Z uses a length. |
| Scale | Scale X / Y | Missing. Unitless factors. Compact uniform editing and independent axes share one entry. |
| — | Rotate X / Y | Missing. Independent axis rotations in the ordered sequence. |
| Rotate | Rotate Z | Missing. Compact rotate changes the in-plane angle. |
| Skew X / Skew Y | Skew X / Y | Missing. Two angles. Preserve order relative to rotate/scale. |
| Origin | Origin | Missing. Center, edges/corners or exact transform-origin coordinates on the transformed element. |
| Perspective | Perspective | Missing. None or positive length on a parent of transformed children. |
| — | Backface | Missing. Visible/hidden on the rotated element. |
| — | 3D children | Missing. Flat/preserve-3d on the parent that carries transformed children. |

### Motion and rules · tickets 11–13

| Contextual row | Expanded row | Current status and proposed behavior |
|---|---|---|
| Motion · + / No transitions or animations | Transitions · + / Add property | Missing. Append a transition for an animatable property on its authored target. Show empty state after the last motion entry is removed. |
| — | Property | Missing. Pick an applicable animatable visual property, such as opacity or transform. Keep a separate timing tuple per property. |
| — | Duration | Missing. Nonnegative time in ms or s. |
| — | Easing | Missing. Linear, ease, ease-in, ease-out, ease-in-out or valid cubic-bezier. |
| — | Delay | Missing. Signed time. Test a delayed hover change and reversal. |
| Motion · + | Keyframe animation · + / Animation | Missing. Create or select a named animation independently of transitions. |
| — | Duration | Missing. Nonnegative time for one iteration. |
| — | Delay | Missing. Signed start delay. |
| — | Easing | Missing. Same easing vocabulary as transitions, stored on the animation. |
| — | Iterations | Missing. Nonnegative count or infinite. |
| — | Direction | Missing. Normal, reverse, alternate or alternate-reverse. |
| — | Fill mode | Missing. None, forwards, backwards or both. |
| — | Play state | Missing. Running or paused. |
| — | Reduced motion | Missing. Apply the chosen policy when prefers-reduced-motion is reduce. Compare actual playback under both preferences. |
| — | Edit keyframes | Missing. Edit stops and their property values on the selected definition. Distinguish animation fill mode from surface paint. |
| Responsive & states · Breakpoint | Responsive & states · Target | Partial. Canvas viewport already selects base/Tablet/Mobile and scopes edits. Bind inspector selector and badge to that same target. |
| — | Range | Missing. Display actual effective width range from the canvas resolver. |
| State | Selector state | Missing. Preview the chosen authored state and support real interaction. |
| Cascade | Cascade | Partial. Existing field-level source, mixed-source and reset UI for breakpoints. Show inherited/local source per property in the complete active condition. Choosing local creates an override on edit. |
| Container | Container query · Container name | Missing. Compact selector chooses the query ancestor. Expanded name identifies its authored query container. |
| — | Query axis | Missing. Show axis and containment capability of the named ancestor. |
| — | Min / max | Missing. Optional inclusive size bounds on that axis. Reject max below min. Verify a size change with constant viewport. |
| — | Preference query · Color scheme | Missing. Use system/unrestricted, light or dark. |
| — | Contrast | Missing. Unrestricted, more or less. Both preferences can qualify the same rule. |
| — | Reset override | Partial. Property/group resets exist at the active breakpoint. Extend to state and query, leaving other properties/scopes intact. |
| Advanced · Cursor | Advanced CSS · Cursor | Missing. Auto, default, pointer, text, move or a valid CSS cursor keyword on the authored surface. |
| Pointer events | Pointer events | Missing. Auto/none for content hit testing. Layers and inspector stay keyboard accessible. |
| User select | Text selection | Missing. Auto, text, none or all on the authored content. |
| Resize | — | Missing. None, horizontal, vertical or both. Offer on non-inline resizable boxes with overflow other than visible/clip. Drag the actual handle on a constrained Box and measure it. |
| — | Touch action | Missing. Auto, none, manipulation, pan-x or pan-y. Exercise on a touch-capable preview. |
| — | Scroll snap | Missing. Scrollport axis none/x/y/both and mandatory/proximity strictness. Verify a real scroll settles on an aligned child. |
| — | Scroll behavior | Missing. Auto or smooth on a scrollable element. Trigger a programmatic scroll and observe intermediate position. |
| Custom CSS | Custom declaration · Property / Value / Add declaration | Missing. One scoped name/value per entry, with validation, edit and removal in both presentations. Raw editors for individual properties do not provide this list. |

The expanded frame’s reading key (“Element-specific”, “Conditional controls”, “Example values”) and closing scope note apply to every row. Runtime results are **unverified**. Ticket 14 should record the selected layer, active condition, rendered element and observed result for each row, including the empty states in the contextual inspector.
