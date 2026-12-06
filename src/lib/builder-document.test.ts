import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDocumentOperation, duplicateSubtree, canInsertAt, insertionAtSelection, proposeNodeMove, proposeNodeMoveAt, resolveStyleProperty, resolveStyles, selectionAfterDelete, validatePageTree, type InsertionTarget, type PageDocument, type SiteDocument } from "./builder-document.ts";
import { buildSection, createBlock, createSection, sectionPresets } from "./builder-presets.ts";
import { emptyDocument, loadEditorSave } from "./builder-storage.ts";
import { breakpointForWidth } from "./builder-breakpoints.ts";

function blankPage(): PageDocument {
  return { id: "page", name: "Studio", title: "Studio", slug: "studio", nodes: {}, rootIds: [] };
}

test("canvas breakpoint boundaries preserve fractional widths and cascading rules", () => {
  const node = createBlock("action", "button");
  node.styles = { base: { opacity: 1 }, tablet: { opacity: 0.6 }, mobile: { opacity: 0.4 } };
  for (const [width, breakpoint, opacity] of [
    [509, "mobile", 0.4], [509.99, "mobile", 0.4], [510, "tablet", 0.6], [511, "tablet", 0.6],
    [767, "tablet", 0.6], [768, "tablet", 0.6], [768.01, "base", 1], [769, "base", 1],
  ] as const) {
    assert.equal(breakpointForWidth(width), breakpoint);
    assert.equal(resolveStyles(node, breakpointForWidth(width)).opacity, opacity);
  }
});

test("reset an overlapped conditional declaration without deleting its winning neighbor", () => {
  const page = blankPage();
  const node = createBlock("action", "button");
  page.rootIds = [node.id];
  page.nodes[node.id] = node;
  node.styles.base = { opacity: 1 };
  const when = { state: "focus-visible" } as const;
  node.rules = [
    { breakpoint: "tablet", when, styles: { opacity: 0.6, outlineWidth: "3px" } },
    { breakpoint: "tablet", when: { ...when, contrast: "more" }, styles: { opacity: 0.2 } },
  ];
  const environment = { states: ["focus", "focus-visible"], contrast: "more" } as const;
  const resolved = resolveStyleProperty(node, "tablet", "opacity", environment, when);
  assert.equal(resolved.current.value, 0.2);
  assert.equal(resolved.resetTo?.value, 0.2);
  const changed = applyDocumentOperation(documentWith(page), { type: "node.resetStyle", pageId: page.id,
    nodeId: node.id, breakpoint: "tablet", when, property: "opacity" });
  const result = changed.pages[0].nodes.action;
  assert.equal(resolveStyles(result, "tablet", environment).opacity, 0.2);
  assert.deepEqual(result.rules?.[0].styles, { outlineWidth: "3px" });
  assert.equal(resolveStyles(result, "tablet", { states: ["focus-visible"] }).opacity, 1);
});

function documentWith(page = blankPage()): SiteDocument {
  return { ...emptyDocument, pages: [page] };
}

function insertPreset(id: string) {
  let sequence = 0;
  const preset = sectionPresets.find((candidate) => candidate.id === id)!;
  const subtree = buildSection(preset, () => `node-${++sequence}`);
  return applyDocumentOperation(documentWith(), {
    type: "node.insert", pageId: "page", parentId: null, index: 0, ...subtree,
  });
}

test("property sources follow the renderer cascade and preserve explicit values equal to inherited ones", () => {
  const node = {
    ...createBlock("box", "box"),
    metadata: { appearance: "preset-card" },
    styles: { base: { fontSize: 24, gap: "1rem" }, tablet: { fontSize: 20 }, mobile: { fontSize: 20 } },
  };
  assert.deepEqual(resolveStyleProperty(node, "mobile", "fontSize"), {
    current: { source: "mobile", value: 20 },
    resetTo: { source: "tablet", value: 20 },
  });
  assert.deepEqual(resolveStyleProperty(node, "tablet", "fontSize"), {
    current: { source: "tablet", value: 20 },
    resetTo: { source: "base", value: 24 },
  });
  assert.deepEqual(resolveStyleProperty(node, "mobile", "gap"), { current: { source: "base", value: "1rem" } });
  assert.deepEqual(resolveStyleProperty(node, "base", "gap"), {
    current: { source: "base", value: "1rem" },
    resetTo: { source: "default", value: "0.75rem" },
  });
  assert.deepEqual(resolveStyleProperty(node, "mobile", "display"), { current: { source: "default", value: "grid" } });
  assert.deepEqual(resolveStyleProperty(node, "mobile", "flexDirection"), { current: { source: "default", value: undefined } });
  for (const breakpoint of ["base", "tablet", "mobile"] as const) {
    const resolved = resolveStyles(node, breakpoint);
    for (const property of ["fontSize", "gap", "display", "flexDirection"] as const) {
      assert.equal(resolveStyleProperty(node, breakpoint, property).current.value, resolved[property]);
    }
  }
});

test("gap and placement shorthands replace only the longhands in their editing scope", () => {
  const document = insertPreset("hero");
  const page = document.pages[0];
  const node = page.nodes[page.nodes[page.rootIds[0]].childIds[0]];
  const target = { pageId: page.id, nodeId: node.id };
  const desktop = applyDocumentOperation(document, { type: "node.updateStyle", ...target, breakpoint: "base",
    styles: { gap: "1rem", rowGap: "8px", gridColumn: "2 / span 2" } });
  const mobile = applyDocumentOperation(desktop, { type: "node.updateStyle", ...target, breakpoint: "mobile",
    styles: { gap: "calc(1rem + 2px) 2rem", columnGap: "16px", gridRow: "2" } });
  const placed = applyDocumentOperation(mobile, { type: "node.updateStyle", ...target, breakpoint: "mobile", styles: { gridArea: "header" } });
  const child = placed.pages[0].nodes[node.id];
  assert.deepEqual(child.styles.mobile, { gap: "calc(1rem + 2px) 2rem", columnGap: "16px", gridArea: "header" });
  assert.equal(resolveStyles(child, "mobile").gridColumn, undefined);
  assert.equal(resolveStyleProperty(child, "mobile", "gridColumn").current.value, "header");
  assert.equal(resolveStyleProperty(child, "mobile", "rowGap").current.value, "calc(1rem + 2px)");
  assert.equal(resolveStyleProperty(child, "mobile", "columnGap").resetTo?.value, "2rem");
  const reset = applyDocumentOperation(placed, { type: "node.resetStyle", ...target, breakpoint: "mobile", property: ["gridArea", "columnGap"] });
  const restored = reset.pages[0].nodes[node.id];
  assert.equal(resolveStyles(restored, "mobile").gridColumn, "2 / span 2");
  assert.equal(resolveStyleProperty(restored, "mobile", "columnGap").current.value, "2rem");
  assert.deepEqual(restored.styles.base, desktop.pages[0].nodes[node.id].styles.base);
});

test("resetting a side of an older responsive shorthand restores only that side", () => {
  const page = blankPage();
  const node = createBlock("box", "box");
  node.styles = {
    base: { margin: "-4px auto 2dvw", paddingRight: "15px", overflow: "clip" },
    mobile: { margin: "8px auto calc(2dvw + min(3px, 4px))", padding: "1rem", overflow: "hidden auto" },
  };
  page.rootIds = [node.id];
  page.nodes[node.id] = node;
  const target = { pageId: page.id, nodeId: node.id, breakpoint: "mobile" } as const;
  const original = documentWith(page);
  assert.deepEqual(resolveStyleProperty(node, "mobile", "marginTop"), {
    current: { source: "mobile", value: "8px" },
    resetTo: { source: "base", value: "-4px" },
  });
  const reset = applyDocumentOperation(original, {
    ...target, type: "node.resetStyle", property: ["marginTop", "paddingRight", "overflowX"],
  });
  const restored = reset.pages[0].nodes[node.id];
  assert.deepEqual(restored.styles.mobile, {
    marginRight: "auto", marginBottom: "calc(2dvw + min(3px, 4px))", marginLeft: "auto",
    paddingTop: "1rem", paddingBottom: "1rem", paddingLeft: "1rem", overflowY: "auto",
  });
  assert.equal(resolveStyleProperty(restored, "mobile", "paddingRight").current.value, "15px");
  assert.equal(resolveStyleProperty(restored, "mobile", "overflowX").current.value, "clip");
  const linked = applyDocumentOperation(reset, { ...target, type: "node.updateStyle", styles: { margin: "auto" } });
  assert.equal(linked.pages[0].nodes[node.id].styles.mobile?.marginLeft, undefined);
  assert.deepEqual(restored.styles.base, node.styles.base);
});

test("Hero and Content + media insert ordered, addressable subtrees atomically", () => {
  for (const [id, copyLabels] of [
    ["hero", ["Eyebrow", "Heading", "Description", "CTA button"]],
    ["content-media", ["Eyebrow", "Heading", "Description"]],
  ] as const) {
    const [page] = insertPreset(id).pages;
    const [sectionId] = page.rootIds;
    const [contentId, mediaId] = page.nodes[sectionId].childIds;
    const content = page.nodes[contentId];
    const children = content.childIds.map((id) => page.nodes[id]);

    validatePageTree(page);
    assert.equal(content.parentId, sectionId);
    assert.equal(content.type, "stack");
    assert.equal(page.nodes[sectionId].styles.base.display, "grid");
    assert.equal(page.nodes[mediaId].parentId, sectionId);
    assert.equal(page.nodes[mediaId].type, "image");
    assert.deepEqual(children.map((node) => node.metadata?.label), copyLabels);
    assert.equal(children[0].content.body, id === "hero" ? "Interior architecture" : "Our approach");
    assert.ok(children.every((node) => node.parentId === contentId && Object.values(node.content).some(Boolean)));
  }
});

test("border side and corner resets preserve older shorthand declarations on the other edges", () => {
  const page = blankPage();
  const node = createBlock("button", "button");
  node.styles = {
    base: { borderBottomWidth: "2px", borderTopLeftRadius: "3px" },
    tablet: { borderWidth: "1px 2px 4px", borderRadius: "12px 8px / 4px" },
  };
  page.nodes[node.id] = node;
  page.rootIds = [node.id];
  const target = { pageId: page.id, nodeId: node.id, breakpoint: "tablet" } as const;
  const original = documentWith(page);
  assert.equal(resolveStyleProperty(node, "tablet", "borderBottomWidth").resetTo?.value, "2px");
  assert.equal(resolveStyleProperty(node, "tablet", "borderTopLeftRadius").current.value, "12px 4px");
  const document = applyDocumentOperation(original, {
    ...target, type: "node.resetStyle", property: ["borderBottomWidth", "borderTopLeftRadius"],
  });
  const reset = document.pages[0].nodes[node.id];
  assert.equal(resolveStyleProperty(reset, "tablet", "borderBottomWidth").current.value, "2px");
  assert.equal(resolveStyleProperty(reset, "tablet", "borderRightWidth").current.value, "2px");
  assert.equal(resolveStyleProperty(reset, "tablet", "borderTopLeftRadius").current.value, "3px");
  assert.equal(resolveStyleProperty(reset, "tablet", "borderBottomRightRadius").current.value, "12px 4px");
  assert.deepEqual(reset.styles.base, node.styles.base);
});

test("device hiding round-trips independently of cascading display and the Layers eye", () => {
  const document = insertPreset("hero");
  const page = document.pages[0];
  const id = page.rootIds[0];
  const target = { pageId: page.id, nodeId: id };
  const desktop = { ...target, type: "node.setBreakpointHidden", breakpoint: "base" } as const;
  const hidden = applyDocumentOperation(document, { ...desktop, hidden: true });
  const alsoGloballyHidden = applyDocumentOperation(hidden, { ...target, type: "node.setVisibility", visible: false });
  const save = JSON.stringify({ document: alsoGloballyHidden, selectedPageId: page.id });
  const loaded = loadEditorSave(JSON.parse(save)).document;
  const restored = loaded.pages[0].nodes[id];
  assert.deepEqual(restored.hiddenAt, { base: true });
  assert.equal(resolveStyles(restored, "base").display, "grid");
  const reset = applyDocumentOperation(loaded, { ...desktop, hidden: false }).pages[0].nodes[id];
  assert.equal(reset.hiddenAt, undefined);
  assert.equal(reset.visible, false);
  assert.deepEqual(reset.styles, page.nodes[id].styles);
});

test("Quick insert uses sibling and container positions and keeps Sections at the root", () => {
  const document = insertPreset("hero");
  const [page] = document.pages;
  const [sectionId] = page.rootIds;
  const [contentId] = page.nodes[sectionId].childIds;
  const [eyebrowId, headingId] = page.nodes[contentId].childIds;

  const afterLeaf = insertionAtSelection(page, "text", page.nodes[eyebrowId]);
  assert.deepEqual(afterLeaf, { pageId: page.id, parentId: contentId, index: 1, placement: "after" });
  assert.deepEqual(insertionAtSelection(page, "text", page.nodes[contentId]), {
    pageId: page.id, parentId: contentId, index: page.nodes[contentId].childIds.length, placement: "inside",
  });
  const rootEnd = { pageId: page.id, parentId: null, index: 1, placement: "after" };
  assert.deepEqual(insertionAtSelection(page, "section", page.nodes[eyebrowId]), rootEnd);
  assert.deepEqual(insertionAtSelection(page, "text", null), rootEnd);
  assert.ok(canInsertAt(page, "text", afterLeaf));
  assert.ok(!canInsertAt(page, "section", afterLeaf));
  assert.ok(!canInsertAt(page, "text", { ...afterLeaf, parentId: eyebrowId }));
  assert.ok(!canInsertAt(page, "text", { ...afterLeaf, pageId: "other-page" }));
  assert.ok(!canInsertAt(page, "text", { ...afterLeaf, index: -1 }));
  assert.ok(!canInsertAt(page, "text", { ...afterLeaf, index: page.nodes[contentId].childIds.length + 1 }));

  const updated = applyDocumentOperation(document, { ...afterLeaf, type: "node.insert", node: createBlock("new-text", "text") });
  validatePageTree(updated.pages[0]);
  assert.deepEqual(updated.pages[0].nodes[contentId].childIds.slice(0, 3), [eyebrowId, "new-text", headingId]);
});

test("Moves update both parents and reject cycles and leaf destinations", () => {
  const document = insertPreset("hero");
  const [page] = document.pages;
  const [sectionId] = page.rootIds;
  const [contentId, mediaId] = page.nodes[sectionId].childIds;
  const [eyebrowId, headingId, descriptionId, buttonId] = page.nodes[contentId].childIds;

  const moved = applyDocumentOperation(document, {
    type: "node.move", pageId: page.id, nodeId: mediaId, parentId: contentId, index: 1,
  });
  validatePageTree(moved.pages[0]);
  assert.deepEqual(moved.pages[0].nodes[sectionId].childIds, [contentId]);
  assert.deepEqual(moved.pages[0].nodes[contentId].childIds, [eyebrowId, mediaId, headingId, descriptionId, buttonId]);
  assert.equal(moved.pages[0].nodes[mediaId].parentId, contentId);
  assert.deepEqual(page.nodes[sectionId].childIds, [contentId, mediaId]);

  assert.throws(() => applyDocumentOperation(document, {
    type: "node.move", pageId: page.id, nodeId: contentId, parentId: contentId, index: 0,
  }), /descendant/);
  assert.throws(() => applyDocumentOperation(document, {
    type: "node.move", pageId: page.id, nodeId: mediaId, parentId: headingId, index: 0,
  }), /container/);
  assert.throws(() => applyDocumentOperation(document, {
    type: "node.insert", pageId: page.id, node: { ...createBlock("broken", "box"), childIds: ["missing"] }, parentId: null, index: 0,
  }), /Missing node/);
  assert.throws(() => applyDocumentOperation(document, {
    type: "node.insert", pageId: page.id, node: createBlock("nested-section", "section"), parentId: contentId, index: 0,
  }), /page root/);
});

test("Layer move proposals resolve before and after against the order after removing the source", () => {
  const document = insertPreset("hero");
  const [page] = document.pages;
  const [sectionId] = page.rootIds;
  const [contentId] = page.nodes[sectionId].childIds;
  const [eyebrow, heading, description, button] = page.nodes[contentId].childIds;
  const after = proposeNodeMove(page, eyebrow, description, "after");
  const before = proposeNodeMove(page, button, heading, "before");
  assert.ok(after.operation && before.operation);
  assert.deepEqual(applyDocumentOperation(document, after.operation).pages[0].nodes[contentId].childIds, [heading, description, eyebrow, button]);
  assert.deepEqual(applyDocumentOperation(document, before.operation).pages[0].nodes[contentId].childIds, [eyebrow, button, heading, description]);
  assert.equal(proposeNodeMove(page, eyebrow, heading, "before").operation, null);
  assert.equal(proposeNodeMove(page, heading, eyebrow, "after").operation, null);
  assert.equal(applyDocumentOperation(document, { ...after.operation, index: 0 }), document);
});

test("Layer move proposals support root and nested destinations and reject invalid parents", () => {
  const document = insertPreset("hero");
  const [page] = document.pages;
  const [sectionId] = page.rootIds;
  const [contentId, mediaId] = page.nodes[sectionId].childIds;
  const [eyebrow, heading] = page.nodes[contentId].childIds;
  const before = proposeNodeMove(page, mediaId, heading, "before");
  const inside = proposeNodeMove(page, mediaId, contentId, "inside");
  const root = proposeNodeMove(page, heading, sectionId, "after");
  assert.ok(before.operation && inside.operation && root.operation);
  const [beforePage] = applyDocumentOperation(document, before.operation).pages;
  assert.deepEqual(beforePage.nodes[contentId].childIds.slice(0, 3), [eyebrow, mediaId, heading]);
  const [insidePage] = applyDocumentOperation(document, inside.operation).pages;
  assert.equal(insidePage.nodes[contentId].childIds.at(-1), mediaId);
  assert.equal(insidePage.nodes[mediaId].parentId, contentId);
  const [rootPage] = applyDocumentOperation(document, root.operation).pages;
  assert.deepEqual(rootPage.rootIds, [sectionId, heading]);
  for (const candidate of [beforePage, insidePage, rootPage]) validatePageTree(candidate);

  const snapshot = JSON.stringify(document);
  const cycle = proposeNodeMove(page, contentId, heading, "before");
  const leaf = proposeNodeMove(page, mediaId, heading, "inside");
  const nestedSection = proposeNodeMove(page, sectionId, mediaId, "before");
  assert.equal(cycle.operation, null);
  assert.match(cycle.reason, /descendant/);
  assert.equal(leaf.operation, null);
  assert.match(leaf.reason, /container/);
  assert.equal(nestedSection.operation, null);
  assert.match(nestedSection.reason, /page root/);
  assert.equal(JSON.stringify(document), snapshot);
});

test("Canvas move boundaries support pointer-derived positions and empty containers", () => {
  const initial = insertPreset("hero");
  const [sectionId] = initial.pages[0].rootIds;
  const [contentId, mediaId] = initial.pages[0].nodes[sectionId].childIds;
  const document = applyDocumentOperation(initial, {
    type: "node.insert", pageId: "page", parentId: sectionId, index: 2, node: createBlock("empty", "box"),
  });
  const [page] = document.pages;
  const [eyebrow, heading, description, button] = page.nodes[contentId].childIds;
  const target: InsertionTarget = { pageId: page.id, parentId: contentId, index: 3, placement: "inside" };
  const reorder = proposeNodeMoveAt(page, eyebrow, target);
  assert.ok(reorder.operation);
  assert.deepEqual(applyDocumentOperation(document, reorder.operation).pages[0].nodes[contentId].childIds, [heading, description, eyebrow, button]);
  assert.equal(proposeNodeMoveAt(page, eyebrow, { ...target, index: 1 }).operation, null);

  const intoEmpty = proposeNodeMoveAt(page, heading, { ...target, parentId: "empty", index: 0 });
  assert.ok(intoEmpty.operation);
  assert.deepEqual(intoEmpty, proposeNodeMove(page, heading, "empty", "inside"));
  const moved = applyDocumentOperation(document, intoEmpty.operation).pages[0];
  validatePageTree(moved);
  assert.deepEqual(moved.nodes.empty.childIds, [heading]);
  assert.deepEqual(moved.nodes[contentId].childIds, [eyebrow, description, button]);
  assert.equal(moved.nodes[heading].parentId, "empty");
  assert.match(proposeNodeMoveAt(page, sectionId, target).reason!, /page root/);
  assert.match(proposeNodeMoveAt(page, contentId, target).reason!, /descendant/);
  assert.match(proposeNodeMoveAt(page, heading, { ...target, parentId: mediaId }).reason!, /container/);
  assert.match(proposeNodeMoveAt(page, heading, { ...target, index: 5 }).reason!, /position/);
  assert.match(proposeNodeMoveAt(page, heading, { ...target, pageId: "other-page" }).reason!, /no longer available/);
});

test("Hiding a container and reloading preserves each descendant's own visibility", () => {
  const document = insertPreset("content-media");
  const [page] = document.pages;
  const [sectionId] = page.rootIds;
  const [contentId] = page.nodes[sectionId].childIds;
  const [eyebrowId, headingId] = page.nodes[contentId].childIds;
  const hideHeading = applyDocumentOperation(document, {
    type: "node.setVisibility", pageId: page.id, nodeId: headingId, visible: false,
  });
  const hideContent = applyDocumentOperation(hideHeading, {
    type: "node.setVisibility", pageId: page.id, nodeId: contentId, visible: false,
  });
  const { document: reloaded } = loadEditorSave(JSON.parse(JSON.stringify({ document: hideContent, selectedPageId: page.id })));
  const [savedPage] = reloaded.pages;
  assert.equal(savedPage.nodes[contentId].visible, false);
  assert.deepEqual(savedPage.nodes[contentId].childIds, page.nodes[contentId].childIds);
  assert.equal(savedPage.nodes[eyebrowId].visible, true);
  assert.equal(savedPage.nodes[headingId].visible, false);

  const showContent = applyDocumentOperation(reloaded, {
    type: "node.setVisibility", pageId: page.id, nodeId: contentId, visible: true,
  });
  assert.deepEqual(showContent.pages, hideHeading.pages);
});

test("Deleting a container removes its subtree in a single immutable operation", () => {
  const document = insertPreset("content-media");
  const [page] = document.pages;
  const [rootId] = page.rootIds;
  const [contentId, mediaId] = page.nodes[rootId].childIds;
  assert.equal(selectionAfterDelete(page, page.nodes[contentId]), mediaId);
  assert.equal(selectionAfterDelete(page, page.nodes[mediaId]), contentId);
  assert.equal(selectionAfterDelete(page, page.nodes[rootId]), null);
  const next = applyDocumentOperation(document, { type: "node.delete", pageId: page.id, nodeId: contentId });
  validatePageTree(next.pages[0]);
  assert.deepEqual(Object.keys(next.pages[0].nodes).sort(), [rootId, mediaId].sort());
  assert.equal(selectionAfterDelete(next.pages[0], next.pages[0].nodes[mediaId]), rootId);
  assert.equal(page.nodes[contentId].childIds.length, 3);
});

test("v1 migration keeps saved root order, attached blocks, styles and stable IDs", () => {
  const imageUrl = "data:image/png;base64,dGVzdA==";
  const section = {
    ...createBlock("section-4", "section", {}), metadata: { preset: "content-media" },
    childIds: ["section-4:child:0", "section-4:child:2", "section-4:child:1", "section-4:child:3", "block-3"],
  };
  const [copyId, descriptionId, headingId, mediaId, addedId] = section.childIds;
  const page: PageDocument = {
    ...blankPage(), rootIds: ["block-2", section.id],
    nodes: {
      "block-2": createBlock("block-2", "button", { buttonLabel: "My CTA" }),
      [section.id]: section,
      [copyId]: { ...createBlock(copyId, "stack"), parentId: section.id, metadata: { templateIndex: 0 }, visible: false },
      [descriptionId]: { ...createBlock(descriptionId, "text", { body: "My description" }), parentId: section.id, metadata: { templateIndex: 2 } },
      [headingId]: {
        ...createBlock(headingId, "heading", { title: "My heading" }), parentId: section.id, metadata: { templateIndex: 1 },
        styles: { base: { color: "tomato" }, tablet: { fontSize: 23 }, mobile: { fontSize: 17 } },
      },
      [mediaId]: { ...createBlock(mediaId, "image", { imageUrl, alt: "Project photo" }), parentId: section.id, metadata: { templateIndex: 3 } },
      [addedId]: { ...createBlock(addedId, "text", { body: "Added block" }), parentId: section.id },
    },
  };
  const saved = { document: { ...documentWith(page), version: 1 }, selectedPageId: page.id };
  const loaded = loadEditorSave(saved);
  const [migrated] = loaded.document.pages;
  const [eyebrowId, ...copyChildren] = migrated.nodes[copyId].childIds;
  assert.equal(loaded.document.version, 3);
  assert.equal(loaded.selectedPageId, page.id);
  assert.deepEqual(migrated.rootIds, page.rootIds);
  assert.deepEqual(migrated.nodes[section.id].childIds, [copyId, mediaId, addedId]);
  assert.deepEqual(copyChildren, [descriptionId, headingId]);
  assert.equal(migrated.nodes[eyebrowId].content.body, "Our approach");
  assert.equal(migrated.nodes[copyId].visible, false);
  assert.equal(migrated.nodes[headingId].visible, true);
  assert.equal(migrated.nodes[headingId].parentId, copyId);
  assert.equal(migrated.nodes[descriptionId].content.body, "My description");
  assert.equal(migrated.nodes[headingId].content.title, "My heading");
  assert.equal(migrated.nodes[addedId].content.body, "Added block");
  assert.deepEqual(migrated.nodes[mediaId].content, { imageUrl, alt: "Project photo" });
  assert.deepEqual(migrated.nodes[headingId].styles, page.nodes[headingId].styles);
  assert.deepEqual(resolveStyles(migrated.nodes[headingId], "mobile"), { color: "tomato", fontSize: 17 });
  assert.deepEqual(loadEditorSave(JSON.parse(JSON.stringify(loaded))), loaded);
});

test("older browser saves keep edited content, deletion, visibility and empty pages", () => {
  const save = {
    pages: [{ id: "page", name: "Studio", preset: "landing" }, { id: "empty", name: "Empty", preset: "custom" }],
    selectedPageId: "empty",
    pageContent: {
      page: {
        insertedBlocks: [],
        insertedSections: [{
          id: "hero", preset: "hero", visible: true, childOrder: [1, 0, 2, 3, 4],
          deletedChildIndexes: [2], hiddenChildIndexes: [0],
          childContent: { 1: { title: "Edited hero" } },
          addedBlocks: [{ id: "section-block", kind: "section", content: { title: "Nested section" }, visible: true }],
        }],
      },
    },
  };
  const { document, selectedPageId } = loadEditorSave(save);
  const [page, empty] = document.pages;
  const [copyId, mediaId, addedId] = page.nodes.hero.childIds;
  assert.equal(selectedPageId, "empty");
  assert.deepEqual(empty.rootIds, []);
  assert.deepEqual(page.nodes[copyId].childIds, ["hero:child:1", "hero:child:0", "hero:child:3"]);
  assert.equal(page.nodes["hero:child:1"].content.title, "Edited hero");
  assert.equal(page.nodes["hero:child:0"].visible, false);
  assert.equal(Object.hasOwn(page.nodes, "hero:child:2"), false);
  assert.equal(mediaId, "hero:child:4");
  assert.equal(addedId, "section-block");
  assert.equal(page.nodes[addedId].type, "box");
  assert.equal(page.nodes[addedId].content.title, "Nested section");
});

test("remaining presets materialize their visible copy, controls, images and repeated items", () => {
  const cases = [
    ["navigation", ["Our studio", "Selected work", "Journal"]],
    ["features", ["Made for teams that care about every detail.", "Made to scale", "Built to adapt", "Easy to share"]],
    ["collection", ["View all work →", "Residences", "Hospitality", "Workplaces", "View project"]],
    ["gallery", []],
    ["testimonials", ["Mia Petersen, Founder at Forma"]],
    ["stats", ["12", "48", "06", "projects completed"]],
    ["faq", ["What does a typical project look like?", "How long does it take?", "Where do you work?"]],
    ["cta", ["Ready to make your next page feel like yours?", "Build a site that is unmistakably your own.", "Start a project"]],
    ["contact", ["Contact", "Your name", "you@example.com", "How can we help?", "Send message"]],
    ["footer", ["Studio", "Work", "Journal", "Privacy", "Terms"]],
  ] as const;

  for (const [preset, expectedCopy] of cases) {
    const document = insertPreset(preset);
    const [page] = document.pages;
    const nodes = Object.values(page.nodes);
    validatePageTree(page);
    for (const copy of expectedCopy) {
      assert.ok(nodes.some((node) => Object.values(node.content).includes(copy)), `${preset}: ${copy}`);
    }
    if (preset === "gallery" || preset === "collection") {
      assert.equal(nodes.filter((node) => node.type === "image").length, preset === "gallery" ? 4 : 3);
    }
    if (preset === "contact") assert.equal(nodes.filter((node) => node.type === "input").length, 3);
    const saved = { document, selectedPageId: page.id };
    assert.deepEqual(loadEditorSave(JSON.parse(JSON.stringify(saved))), saved);
  }
});

test("v2 migration preserves edited content, hidden groups, assets, child order and deterministic IDs", () => {
  const root = { ...createSection("root", sectionPresets.find((preset) => preset.id === "collection")!), childIds: ["grid", "heading"] };
  const grid = { ...createBlock("grid", "grid", {}), metadata: { appearance: "preset-grid" }, parentId: root.id, childIds: ["card"] };
  const heading = { ...createBlock("heading", "heading", { title: "My collection", body: "Read more" }), parentId: root.id };
  const card = {
    ...createBlock("card", "card", { title: "My project", body: "", buttonLabel: "Open", href: "/project", alt: "A studio", imageUrl: "data:image/png;base64,dGVzdA==" }),
    parentId: grid.id, visible: false, styles: { base: { color: "salmon" }, mobile: { padding: 8 } },
  };
  const existing = createBlock("card:media", "text", { body: "Keep this ID" });
  const page: PageDocument = {
    ...blankPage(), rootIds: [existing.id, root.id],
    nodes: { root, grid, heading, card, [existing.id]: existing },
  };
  const saved = { document: { ...documentWith(page), version: 2 }, selectedPageId: page.id };
  const before = JSON.stringify(saved);
  const loaded = loadEditorSave(saved);
  const [migrated] = loaded.document.pages;
  const { nodes } = migrated;
  assert.deepEqual(migrated.rootIds, page.rootIds);
  assert.deepEqual(nodes.root.childIds, ["grid", "heading", "root:heading-action"]);
  assert.deepEqual(nodes.grid.childIds, ["card"]);
  assert.equal(nodes.card.parentId, "grid");
  assert.equal(nodes.card.visible, false);
  assert.deepEqual(nodes.card.styles, card.styles);
  assert.deepEqual(nodes.card.childIds, ["card:media-2", "card:title", "card:body", "card:action"]);
  assert.deepEqual(nodes["card:media-2"].content, { imageUrl: card.content.imageUrl, alt: "A studio" });
  assert.deepEqual(nodes["card:title"].content, { title: "My project" });
  assert.deepEqual(nodes["card:body"].content, { body: "" });
  assert.deepEqual(nodes["card:action"].content, { buttonLabel: "Open", href: "/project" });
  assert.deepEqual(nodes[existing.id], existing);
  assert.equal(nodes["root:heading-action"].content.buttonLabel, "Read more");
  assert.equal(JSON.stringify(saved), before);
  assert.deepEqual(loadEditorSave(JSON.parse(before)), loaded);
  assert.deepEqual(loadEditorSave(JSON.parse(JSON.stringify(loaded))), loaded);
});

test("v2 migration keeps deleted or repositioned Content + media nodes as saved", () => {
  const document = insertPreset("content-media");
  const [page] = document.pages;
  const [content, media] = page.nodes[page.rootIds[0]].childIds;
  const [eyebrow, heading] = page.nodes[content].childIds;
  const edited = applyDocumentOperation(document, {
    type: "node.delete", pageId: page.id, nodeId: eyebrow,
  });
  const moved = applyDocumentOperation(edited, {
    type: "node.move", pageId: page.id, nodeId: heading, parentId: null, index: 0,
  });
  const saved = { document: { ...moved, version: 2 }, selectedPageId: page.id };
  assert.deepEqual(loadEditorSave(saved).document, moved);
  assert.deepEqual(moved.pages[0].nodes[page.rootIds[0]].childIds, [content, media]);
});

test("rejects corrupt saves explicitly without mutating the supplied data", () => {
  const pages = [
    { ...blankPage(), rootIds: ["missing"] },
    { ...blankPage(), rootIds: ["node", "node"], nodes: { node: createBlock("node", "text") } },
    { ...blankPage(), nodes: { node: createBlock("node", "text") } },
    {
      ...blankPage(), rootIds: ["node"],
      nodes: { node: { ...createBlock("node", "box"), childIds: ["node"] } },
    },
  ];
  for (const page of pages) {
    const saved = { document: documentWith(page), selectedPageId: null };
    const before = JSON.stringify(saved);
    assert.throws(() => loadEditorSave(saved));
    assert.equal(JSON.stringify(saved), before);
  }
  assert.throws(() => loadEditorSave({ document: { ...emptyDocument, version: 4 } }), /Unsupported/);
});

test("conditional cascade and exact reset use the same winner as the preview", () => {
  const node = createBlock("card", "card");
  const page = blankPage();
  page.nodes[node.id] = node;
  page.rootIds.push(node.id);
  node.styles = { base: { opacity: ".91", width: "clamp(8rem, 50%, 32rem)" }, mobile: { opacity: ".61" } };
  let document = loadEditorSave({ document: { ...documentWith(page), version: 2 } }).document;
  const target = { pageId: page.id, nodeId: node.id, breakpoint: "mobile" as const };
  const range = { nodeId: "ancestor", axis: "inline" as const, min: 240, max: 300 };
  const when = { state: "hover", container: range, colorScheme: "dark" } as const;
  const env = { states: ["hover"], colorScheme: "dark", contrast: "more", containers: new Map([["ancestor", { inline: 240 }]]) } as const;
  for (const rule of [
    { when, value: ".21" },
    { when: { state: "hover", contrast: "more" } as const, value: ".31" },
    { when: { colorScheme: "dark", contrast: "more" } as const, value: ".41" },
    { when: { state: "hover", colorScheme: "dark" } as const, value: ".51" },
  ]) {
    document = applyDocumentOperation(document, { ...target, type: "node.updateStyle", when: rule.when, styles: { opacity: rule.value } });
  }
  const current = document.pages[0].nodes.card;
  assert.equal(resolveStyles(current, "base", env).opacity, ".91");
  assert.equal(resolveStyles(current, "mobile").opacity, ".61");
  for (const size of [239, 240, 300, 301]) {
    const context = { ...env, containers: new Map([["ancestor", { inline: size }]]) };
    const resolved = resolveStyleProperty(current, "mobile", "opacity", context, when);
    assert.equal(resolved.current.value, size === 240 || size === 300 ? ".21" : ".51");
    assert.equal(resolved.current.value, resolveStyles(current, "mobile", context).opacity);
  }
  const property = resolveStyleProperty(current, "mobile", "opacity", env, when);
  assert.deepEqual(property.current.when, when);
  assert.equal(property.resetTo?.value, ".51");
  const reset = applyDocumentOperation(document, { ...target, type: "node.resetStyle", property: "opacity",
    when: { colorScheme: "dark", container: { ...range }, state: "hover" } });
  const saved = loadEditorSave(JSON.parse(JSON.stringify({ document: reset }))).document;
  assert.equal(saved.pages[0].nodes.card.rules?.length, 3);
  assert.equal(resolveStyles(saved.pages[0].nodes.card, "mobile", env).opacity, ".51");
  assert.deepEqual(saved.pages[0].nodes.card.styles, node.styles);
  assert.equal(resolveStyles(current, "mobile", env).opacity, ".21");
});

test("duplicating a subtree remaps container rules and isolates ordered values and keyframes", () => {
  let document = insertPreset("hero");
  const page = document.pages[0];
  const root = page.nodes[page.rootIds[0]];
  const child = page.nodes[root.childIds[0]];
  const target = { pageId: page.id, nodeId: child.id, breakpoint: "base" as const };
  const when = { container: { nodeId: root.id, axis: "inline" as const } };
  const stops = [{ offset: 0, styles: { opacity: "0" } }, { offset: 100, styles: { opacity: "1" } }];
  document = applyDocumentOperation(document, { ...target, type: "node.setKeyframes", name: "fade", stops });
  document = applyDocumentOperation(document, { ...target, type: "node.updateStyle", when,
    styles: { transform: ["rotate(15deg)", "scale(2)"], animationName: "fade" } });
  let sequence = 0;
  const operation = duplicateSubtree(document.pages[0], root, () => "copy-" + sequence++);
  document = applyDocumentOperation(document, operation);
  const copiedTarget = { ...target, nodeId: operation.node.childIds[0] };
  const copiedScope = { container: { ...when.container, nodeId: operation.node.id } };
  document = applyDocumentOperation(document, { ...copiedTarget, type: "node.updateStyle", when: copiedScope,
    styles: { transform: ["scale(3)", "rotate(15deg)"] } });
  document = applyDocumentOperation(document, { ...copiedTarget, type: "node.setKeyframes", name: "fade",
    stops: [{ ...stops[0], styles: { opacity: ".5" } }, stops[1]] });
  const [saved] = loadEditorSave(JSON.parse(JSON.stringify({ document }))).document.pages;
  const env = { containers: new Map([[root.id, { inline: 20 }], [operation.node.id, { inline: 20 }]]) };
  assert.deepEqual(saved.rootIds, [root.id, operation.node.id]);
  assert.deepEqual(saved.nodes[copiedTarget.nodeId].rules?.[0].when, copiedScope);
  assert.equal(resolveStyles(saved.nodes[child.id], "base", env).transform, "rotate(15deg) scale(2)");
  assert.equal(resolveStyles(saved.nodes[copiedTarget.nodeId], "base", env).transform, "scale(3) rotate(15deg)");
  assert.deepEqual(saved.nodes[child.id].keyframes, [{ name: "fade", stops }]);
  assert.equal(saved.nodes[copiedTarget.nodeId].keyframes?.[0].stops[0].styles.opacity, ".5");
});

test("storage rejects ambiguous rules, malformed lists, ranges and timelines", () => {
  const page = blankPage();
  const card = createBlock("card", "card");
  page.rootIds.push(card.id);
  const rule = { breakpoint: "base", when: { contrast: "more" }, styles: { opacity: 1 } };
  for (const invalid of [
    { rules: [rule, rule] }, { rules: [{ ...rule, when: { state: "unknown" } }] },
    { rules: [{ ...rule, when: { container: { nodeId: "parent", axis: "inline", min: 300, max: 299 } } }] },
    { styles: { base: { transform: [] } } }, { styles: { base: { fontSize: ["12px"] } } },
    { keyframes: [{ name: "fade", stops: [{ offset: 50, styles: {} }] }] },
  ]) {
    assert.throws(() => loadEditorSave({ document: documentWith({ ...page, nodes: { card: { ...card, ...invalid } } } as PageDocument) }));
  }
});
