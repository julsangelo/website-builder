# Style tab UX specification

## Purpose and scope

Help a first-time website builder predict what a style control will change from its label, diagram, and immediate preview feedback. Use familiar visual editing patterns for routine tasks and keep precise CSS values in Advanced.

This specification refines the Style tab described in [Layers and inspector usability](layers-and-inspector-usability.md) and [Editor composition and inspector](editor-composition-and-inspector.md). For section scrolling, selection context, control order, and labels, follow this specification. The existing document model, layer selection, content editing, responsive cascade, and persistence contracts still apply.

## Requirements across tickets

- Reuse existing document operations and shared inspector controls. Opening an inspector or switching devices must preserve saved values, including custom CSS and older documents.
- Apply valid edits immediately to the selected node at the active breakpoint. Invalid input gives nearby feedback and preserves the last valid preview. Keep continuous edits coherent in undo history.
- Use visible labels for unfamiliar choices and accessible names for icon buttons. Support keyboard selection, visible focus, and narrow panels. Preserve the editor’s current visual language.

## 1. Selection context and scrolling

**Outcome:** Users can identify the selected layer and device, and collapsing a section frees its space.

Show the selected layer’s display name and active canvas breakpoint together inside Style, for example **Hero heading · Mobile**. Identify a selection hidden by itself or an ancestor. With no selection, show “Select an element on the canvas or in Layers to edit its style.”

Use one vertical scroll area with collapsible sections and sticky headings. Preserve outer sidebar resizing and the compact inspector. Lead with Layout for containers, Text for headings and plain text, and framing for images. Continue to show only applicable controls. Keep the context line compact and omit class names and duplicate content fields.

**Acceptance:** Select a long-named nested layer from the canvas and from Layers. Switch devices, select a hidden descendant, and clear selection. At the minimum supported width, collapse the first section and verify the next moves up, keyboard focus stays visible, and the panel has no horizontal overflow.

## 2. Responsive values and reset

**Outcome:** Users can identify a value’s source and predict the result of resetting it.

Resolve each property against Desktop, Tablet, and Mobile using the existing cascade. Use source labels such as **From Tablet** and **Changed on Mobile**. Give ordinary defaults low visual emphasis. For a compound control, represent mixed sources accurately. A local reset removes only the targeted properties at the active breakpoint.

Give reset an accessible name and tooltip that describe the result, for example “Restore Tablet size · 16 px”. Use “Restore default” when the effective renderer default cannot be stated reliably.

**Acceptance:** Set heading size to 24 px on Desktop, 20 px on Tablet, and 16 px on Mobile. Reset Mobile to see 20 px from Tablet. Reset Tablet to see both smaller devices inherit 24 px. Verify undo, redo, and reload.

## 3. Arrangement, alignment, and gap

**Outcome:** A user can center two buttons in a row and set the space between them without entering CSS.

Give Row, Column, Grid, and the existing Free mode visible labels and small diagrams using the same example children. Retain a simple column-count control for Grid. Show alignment in the context of the current arrangement so the direction of movement is clear. Preserve supported distribution choices. Put Gap alongside these controls with a visible unit and an illustration of the space between children.

Expose each control where it affects the layout. Layout changes preserve child identity and order. Show an existing custom value accurately until the user chooses a replacement.

**Acceptance:** Put two buttons in a centered row with a 16 px gap, switch to a column, then a two-column grid. Confirm the preview matches each diagram and undo restores the prior arrangement. Operate the choices by keyboard at the minimum panel width.

## 4. Sizing and spacing

**Outcome:** Users can distinguish fitting content from filling a parent, and inner spacing from outer spacing.

For Width and Height, pair diagrams with **Fit content**, **Fill available space**, and **Fixed size** wherever the canvas supports the mode. Fixed size exposes an amount and unit. Keep custom values visible and editable in Advanced.

Use **Inner spacing (padding)** and **Outer spacing (margin)**. Uniform values use one linked input. When sides differ, position four labeled inputs around a box. Before linking unequal sides, identify which value will be applied to all sides. Preserve supported units and negative margins.

**Acceptance:** Inside a card, switch a button between fit, fill, and fixed width. Give the card 16 px padding, edit only the bottom, link all sides, then undo to recover the four values. Check a custom dimension and a negative margin through reload.

## 5. Layout usability walkthrough

**Outcome:** Both novice tasks have been exercised and observed friction is recorded.

Use a disposable editor page. Task A starts with a card containing two buttons. Put them side by side, center them, add 16 px between them, and add 24 px inside the card. Task B starts with a nested heading that inherits its mobile size. Select it, change its size only on Mobile, then restore its inherited size.

Record control choices, scrolling, backtracking, and the preview result. For Task B, check when the target layer, active device, inherited source, and reset outcome are discoverable. If a first-time user is available, give them only the task descriptions and ask what they expect a control to change.

**Acceptance:** Run both tasks at default and minimum supported inspector widths. Report reproducible issues with steps, expected behavior, and observed behavior. Flag wrong-layer and wrong-device edits first. Distinguish an AI browser walkthrough from observed human behavior. Deliver findings in the chat for use in subsequent tickets.

## 6. Text controls

**Outcome:** Users can set font, size, weight, alignment, and color from the main Text section.

Use **Text** as the section label. Prioritize font family, weight, size, and color. Keep the searchable font picker and live sample. Use readable weight names, visible size units, and alignment icons with accessible names and selected states. Keep line spacing readily available.

Place letter spacing, capitalization, wrapping, and custom typography values in Advanced. Preserve existing custom families, weights, and units. Keep wording editable on the canvas and semantic heading level in Settings.

**Acceptance:** Check heading, paragraph, and button selections. Choose a font by keyboard, change heading size on Mobile, reset it, undo, and reload. Verify the picker and fields fit at minimum width.

## 7. Appearance and image fills

**Outcome:** Users can recognize surface controls and change a background image within Fill.

Group Fill, Border, Corners, and Shadow. Keep the color swatch, transparent state, and synchronized opacity slider and percentage. Give shadow presets visual samples and retain custom shadows and blend modes in Advanced.

Place **Add image URL** and its inline field in Fill. Keep the thumbnail, Change, and Remove actions together. An invalid URL shows a nearby error and preserves the previous image. For image nodes, place framing near the top. Illustrate **Fit** and **Crop** using the same image and frame, and retain original size and positioning. Preserve in-canvas replacement of image elements.

**Acceptance:** Check a card fill, transparent surface, custom shadow, and portrait image inside a landscape frame. Check invalid URLs, focus, responsive overrides, undo, and reload.

## 8. Regression and accessibility

**Outcome:** Implemented controls pass the core editing tasks across devices, panel sizes, and input methods.

Repeat both walkthrough tasks from section 5 through the normal editor. Cover Desktop, Tablet, and Mobile canvas breakpoints, default and minimum sidebar widths, and the compact inspector. Check selection from Layers and canvas, section collapse, scroll behavior, keyboard operation, accessible names and states, visible focus, and horizontal overflow.

Open a previously saved page with custom values and breakpoint overrides. Selecting layers or switching devices must preserve the stored styles. Exercise a numeric edit, a slider drag, linking sides, an image edit, and reset. Check that each completed gesture undoes coherently and that redo, autosave, and reload preserve the intended result.

**Acceptance:** Run relevant browser and document tests, lint, typecheck, and a production build if available. Report passed scenarios, fixes, and any unverified behavior.
