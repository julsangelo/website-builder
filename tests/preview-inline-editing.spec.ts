import { openAdvanced, restoreStyle, scrollPastHeading, stylePanel } from "./inspector-controls";
import { expect, test, type Page } from "@playwright/test";

import { buildSection, createBlock, sectionPresets } from "../src/lib/builder-presets";
import { editorStorageKey, emptyDocument } from "../src/lib/builder-storage";

function savedStatus(page: Page) {
  return page.getByRole("status").filter({ hasText: /^All changes saved$/ });
}

test.beforeEach(async ({ page }) => {
  let sequence = 0;
  const sections = sectionPresets
    .filter(({ id }) => id === "hero" || id === "content-media")
    .map((preset) => buildSection(preset, () => `node-${++sequence}`));
  const document = {
    ...emptyDocument,
    pages: [{
      id: "studio",
      name: "Studio",
      title: "Studio",
      slug: "studio",
      rootIds: sections.map(({ node }) => node.id),
      nodes: Object.assign({}, ...sections.map(({ node, descendants }) => ({ [node.id]: node, ...descendants }))),
    }],
  };

  await page.goto("/");
  await expect(savedStatus(page)).toBeVisible();
  await page.evaluate(({ key, saved }) => {
    localStorage.setItem(key, JSON.stringify(saved));
  }, { key: editorStorageKey, saved: { document, selectedPageId: "studio" } });
  await page.reload();
  await expect(savedStatus(page)).toBeVisible();
});

test("Hero single-click selection, cancel, commit, undo and reload", async ({ page }) => {
  const heading = page.locator('article [data-node-id][aria-label="Hero"] h1');
  const original = "Spaces for slower living.";
  const undo = page.getByRole("button", { name: "Undo", exact: true });

  await heading.click();
  await expect(heading.locator("..")).toHaveAttribute("aria-pressed", "true");
  await expect(heading.getByRole("textbox")).toHaveCount(0);
  await heading.dblclick();
  const draft = heading.getByRole("textbox", { name: "Heading" });
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(original);
  await draft.fill("Discard this change");
  await draft.press("Escape");
  await expect(heading).toHaveText(original);
  await expect(undo).toBeDisabled();

  await heading.dblclick();
  await draft.press("Control+Enter");
  await expect(undo).toBeDisabled();

  await heading.dblclick();
  await draft.fill("A new");
  await draft.press("End");
  await draft.pressSequentially(" Hero");
  await draft.press("Control+Enter");
  await expect(heading).toHaveText("A new Hero");
  await undo.click();
  await expect(heading).toHaveText(original);
  await expect(undo).toBeDisabled();

  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await expect(heading).toHaveText("A new Hero");
});

test("Content + media commits eyebrow and multiline description in the mobile viewport", async ({ page }) => {
  await page.getByRole("button", { name: "Mobile viewport" }).click();
  const section = page.locator('article [data-node-id][aria-label="Content + media"]');
  const eyebrow = section.locator('[data-node-id][aria-label="Eyebrow"]');
  const description = section.locator('[data-node-id][aria-label="Description"] p');
  const original = "A thoughtful system creates a clear path from first impression to lasting connection.";
  const copy = "First line\n\nLast line";

  await eyebrow.getByText("Our approach").dblclick();
  const eyebrowDraft = eyebrow.getByRole("textbox", { name: "Eyebrow" });
  await expect(eyebrowDraft).toBeFocused();
  await eyebrowDraft.fill("Our process");
  await eyebrowDraft.press("Meta+Enter");
  await expect(eyebrow).toHaveText("Our process");

  await description.dblclick();
  await description.getByRole("textbox", { name: "Description" }).fill(copy);
  await eyebrow.getByText("Our process").click();
  await expect(description).toHaveText(copy);
  await expect(description).toHaveCSS("white-space", "pre-wrap");

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(description).toHaveText(original);
  await expect(eyebrow).toHaveText("Our process");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await expect(eyebrow).toHaveText("Our process");
  expect(await description.textContent()).toBe(copy);
});

test("Hero button label and link are editable without navigation", async ({ page, context }) => {
  await page.getByRole("button", { name: "Tablet viewport" }).click();
  const button = page.locator('article [data-node-id][aria-label="CTA button"]');
  const original = "Explore our work ↗";
  const url = page.url();
  const openLink = async () => {
    await page.getByRole("button", { name: "Edit button link" }).click();
    return page.getByRole("dialog", { name: "Button link" });
  };

  await button.getByText(original).dblclick();
  const draft = button.getByRole("textbox", { name: "Button label" });
  await expect(draft).toBeFocused();
  await draft.fill("View the work");
  await draft.press("Control+Enter");
  const link = await openLink();
  await link.getByRole("textbox", { name: "URL" }).fill("/projects");
  await link.getByRole("combobox", { name: "Open in" }).selectOption("_blank");
  await link.getByRole("button", { name: "Save link" }).click();
  await expect(link).toBeHidden();

  await button.getByText("View the work").click();
  await expect(page).toHaveURL(url);
  expect(context.pages()).toHaveLength(1);

  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.click();
  await expect(button).toHaveText("View the work");
  const undoneLink = await openLink();
  await expect(undoneLink.getByRole("textbox", { name: "URL" })).toHaveValue("");
  await undoneLink.getByRole("textbox", { name: "URL" }).press("Escape");
  await undo.click();
  await expect(button).toHaveText(original);
  await expect(undo).toBeDisabled();

  const redo = page.getByRole("button", { name: "Redo", exact: true });
  await redo.click();
  await redo.click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await button.getByText("View the work").click();
  const savedLink = await openLink();
  await expect(savedLink.getByRole("textbox", { name: "URL" })).toHaveValue("/projects");
  await expect(savedLink.getByRole("combobox", { name: "Open in" })).toHaveValue("_blank");
});

test("Hero image replacement validates URLs and uploads, preserves height, and saves one undo step", async ({ page }) => {
  const section = page.locator('article [data-node-id][aria-label="Hero"]');
  const surface = section.locator("[data-image-surface]");
  const image = surface.locator("img");
  const inspector = page.getByRole("tab", { name: "Style", exact: true }).locator("xpath=ancestor::aside");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  const source = "/prototype/forma-hero.png";
  const openEditor = async () => {
    await surface.dblclick();
    const editor = page.getByRole("dialog", { name: "Replace image" });
    await expect(editor.getByRole("textbox", { name: "Image URL" })).toBeFocused();
    return editor;
  };

  await section.click({ position: { x: 2, y: 2 } });
  await expect(inspector.getByRole("tab", { name: "Settings", exact: true })).toBeVisible();
  await expect(inspector.getByRole("button", { name: "Layout & size", exact: true })).toBeVisible();
  await expect(inspector.getByText(/Inheriting|Hero section/)).toHaveCount(0);
  const height = await surface.evaluate((element) => element.clientHeight);
  expect(height).toBe(await section.evaluate((element) => element.clientHeight));

  let editor = await openEditor();
  await expect(inspector.getByRole("textbox", { name: "Image URL" })).toHaveCount(0);
  await editor.getByRole("textbox", { name: "Image URL" }).fill(source);
  await editor.getByRole("textbox", { name: "Alt text" }).fill("Original interior");
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(image).toHaveAttribute("src", source);
  await expect(image).toHaveAttribute("alt", "Original interior");
  await expect(image).toHaveCSS("object-fit", "cover");

  await page.route("**/invalid-image.png", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "invalid image" }));
  editor = await openEditor();
  const url = editor.getByRole("textbox", { name: "Image URL" });
  await url.clear();
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(editor.getByRole("alert")).toContainText("Enter an HTTP or HTTPS image URL");
  await url.fill("/invalid-image.png");
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(editor.getByRole("alert")).toContainText("This URL could not be loaded as an image");
  await expect(image).toHaveAttribute("src", source);

  const upload = editor.getByLabel("Upload image");
  await upload.setInputFiles({ name: "unsupported.txt", mimeType: "text/plain", buffer: Buffer.from("invalid image") });
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(editor.getByRole("alert")).toContainText("Choose a supported image file");
  await upload.setInputFiles({ name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("invalid image") });
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(editor.getByRole("alert")).toContainText("This file could not be loaded as an image");
  await expect(image).toHaveAttribute("src", source);

  await upload.setInputFiles("public/prototype/forma-project-1.png");
  await editor.getByRole("textbox", { name: "Alt text" }).fill("Uploaded interior");
  await editor.getByRole("combobox", { name: "Object fit" }).selectOption("contain");
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(editor).toBeHidden();
  await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(image).toHaveAttribute("alt", "Uploaded interior");
  await expect(image).toHaveCSS("object-fit", "contain");
  expect(await image.evaluate((element) => element.clientHeight)).toBe(height);

  await undo.click();
  await expect(image).toHaveAttribute("src", source);
  await expect(image).toHaveAttribute("alt", "Original interior");
  await expect(image).toHaveCSS("object-fit", "cover");
  await undo.click();
  await expect(image).toHaveCount(0);
  await expect(undo).toBeDisabled();

  await redo.click();
  await redo.click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(image).toHaveAttribute("alt", "Uploaded interior");
  await expect(image).toHaveCSS("object-fit", "contain");
  expect(await image.evaluate((element) => element.clientHeight)).toBe(height);
});

for (const viewport of ["Tablet", "Mobile"]) {
  test(`Content + media image can be edited and cancelled in the ${viewport.toLowerCase()} viewport`, async ({ page }) => {
    await page.getByRole("button", { name: `${viewport} viewport` }).click();
    const surface = page.locator('article [data-node-id][aria-label="Content + media"] [data-image-surface]');
    await surface.dblclick();
    const editor = page.getByRole("dialog", { name: "Replace image" });
    const url = editor.getByRole("textbox", { name: "Image URL" });
    await expect(url).toBeFocused();
    await url.fill("/prototype/forma-project-2.png");
    await url.press("Escape");
    await expect(editor).toBeHidden();
    await expect(surface.locator("img")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  });
}

test("Layout changes flex and grid flow while keeping child and Layer order", async ({ page }) => {
  const container = page.locator('article [data-node-id][aria-label="Content + media"] [data-node-id][aria-label="Content"]');
  const childIds = () => container.locator(":scope > [data-node-id]").evaluateAll((children) =>
    children.map((child) => child.getAttribute("data-node-id")));
  const children = await childIds();
  const display = page.getByRole("combobox", { name: "Display" });
  const direction = page.getByRole("combobox", { name: "Direction" });
  const wrap = page.getByRole("combobox", { name: "Wrap" });
  const columns = page.getByRole("textbox", { name: "Grid columns" });
  const rows = page.getByRole("textbox", { name: "Grid rows" });
  const gap = page.getByRole("textbox", { name: "Gap", exact: true });
  const heading = page.getByRole("button", { name: "Layout & size", exact: true });
  const undo = page.getByRole("button", { name: "Undo", exact: true });

  const id = await container.getAttribute("data-node-id");
  await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Content", exact: true }).click();
  await openAdvanced(page, "Layout & size");
  await expect(display).toHaveValue("flex");
  await expect(columns).toHaveCount(0);
  await direction.selectOption("row");
  await wrap.selectOption("wrap");
  await page.getByRole("combobox", { name: "Align items" }).selectOption("center");
  await page.getByRole("combobox", { name: "Justify content" }).selectOption("space-between");
  await expect(container).toHaveCSS("flex-direction", "row");
  await expect(container).toHaveCSS("flex-wrap", "wrap");
  await expect(container).toHaveCSS("align-items", "center");
  await expect(container).toHaveCSS("justify-content", "space-between");

  await display.selectOption("grid");
  await expect(container).toHaveCSS("display", "grid");
  await expect(direction).toHaveCount(0);
  await undo.click();
  await expect(container).toHaveCSS("display", "flex");
  await expect(direction).toHaveValue("row");
  await display.selectOption("grid");
  await columns.fill("1fr 1fr");
  await rows.fill("80px 100px");
  await gap.fill("18px");
  await expect(container).toHaveCSS("grid-template-rows", "80px 100px");
  await expect(container).toHaveCSS("gap", "18px");
  await expect.poll(() => container.locator(":scope > [data-node-id]").evaluateAll(([first, second, third]) => {
    const [a, b, c] = [first, second, third].map((child) => child.getBoundingClientRect());
    return b.left > a.left && c.top > a.top;
  })).toBe(true);
  expect(await childIds()).toEqual(children);
  const layerIds = await page.locator("[data-layer-node-id]").evaluateAll((layers) =>
    layers.map((layer) => layer.getAttribute("data-layer-node-id")));
  expect(layerIds.filter((layer) => children.includes(layer))).toEqual(children);

  await page.setViewportSize({ width: 1440, height: 760 });
  const layoutScroll = page.locator('[data-slot="scroll-area-viewport"]').filter({ has: heading });
  await scrollPastHeading(heading);
  await expect(heading.locator("..")).toHaveCSS("position", "sticky");
  await expect(heading.locator("..")).not.toHaveCSS("box-shadow", "none");
  await expect.poll(async () => {
    const [headerBox, scrollBox] = await Promise.all([heading.boundingBox(), layoutScroll.boundingBox()]);
    return Math.abs(headerBox!.y - scrollBox!.y);
  }).toBeLessThan(2);

  await container.getByText("Our approach").click();
  await expect(heading).toBeVisible();
  await expect(direction).toHaveCount(0);
});

test("Layout overrides inherit across viewports and survive reload and undo", async ({ page }) => {
  const section = page.locator('article [data-node-id][aria-label="Content + media"]');
  const selectSection = async () => {
    const id = await section.getAttribute("data-node-id");
    await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Content + media", exact: true }).click();
  };
  const desktop = page.getByRole("button", { name: "Desktop viewport" });
  const tablet = page.getByRole("button", { name: "Tablet viewport" });
  const mobile = page.getByRole("button", { name: "Mobile viewport" });
  const display = page.getByRole("combobox", { name: "Display" });
  const columns = page.getByRole("textbox", { name: "Grid columns" });
  const gap = page.getByRole("textbox", { name: "Gap", exact: true });
  const resetGap = restoreStyle(page, "Gap");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });

  await selectSection();
  await openAdvanced(page, "Layout & size");
  await expect(gap).toHaveValue("normal");
  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await columns.fill("2fr 1fr");
  await gap.fill("24px");
  await expect(section).toHaveCSS("gap", "24px");
  await gap.fill("-3px");
  await expect(gap).toHaveAttribute("aria-invalid", "true");
  await expect(section).toHaveCSS("gap", "24px");
  await mobile.click();
  await openAdvanced(page, "Layout & size");
  await expect(columns).toHaveValue("2fr 1fr");
  await expect(gap).toHaveValue("24px");
  await expect(resetGap).toHaveCount(0);
  await desktop.click();
  await openAdvanced(page, "Layout & size");
  await expect(columns).toHaveValue("repeat(2, minmax(0, 1fr))");
  await expect(section).toHaveCSS("gap", "normal");

  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await resetGap.click();
  await expect(section).toHaveCSS("gap", "normal");
  await undo.click();
  await expect(section).toHaveCSS("gap", "24px");
  await redo.click();
  await expect(section).toHaveCSS("gap", "normal");
  await undo.click();
  await display.selectOption("none");
  await expect(section).toBeHidden();
  await expect(gap).toHaveCount(0);
  await expect(restoreStyle(page, "Display")).toHaveAccessibleName("Restore Desktop display · grid");
  await restoreStyle(page, "Display").click();
  await expect(section).toHaveCSS("display", "grid");
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectSection();
  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await expect(columns).toHaveValue("2fr 1fr");
  await expect(section).toHaveCSS("gap", "24px");
  await resetGap.click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectSection();
  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await expect(gap).toHaveValue("normal");
  await expect(resetGap).toHaveCount(0);
});

test("Spatial Layout fields resize containers, validate values, and apply position and overflow", async ({ page }) => {
  const section = page.locator('article [data-node-id][aria-label="Content + media"]');
  const id = await section.getAttribute("data-node-id");
  await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Content + media", exact: true }).click();
  await expect(section).toHaveAttribute("aria-pressed", "true");
  const field = (name: string) => page.getByRole("textbox", { name, exact: true });

  await openAdvanced(page, "Layout & size");
  await field("Width").fill("340");
  await expect(field("Width")).toHaveAttribute("aria-invalid", "true");
  await expect(section).not.toHaveCSS("width", "340px");
  await field("Width").fill("340px");
  await expect(section).toHaveCSS("width", "340px");
  await field("Min width").fill("360px");
  await expect(section).toHaveCSS("width", "360px");
  await field("Max width").fill("380px");
  await field("Width").fill("420px");
  await expect(section).toHaveCSS("width", "380px");
  await field("Height").fill("220px");
  await field("Min height").fill("240px");
  await expect(section).toHaveCSS("height", "240px");
  await field("Max height").fill("260px");
  await field("Height").fill("300px");
  await expect(section).toHaveCSS("height", "260px");

  await openAdvanced(page, "Spacing");
  await field("Margin").fill("-4px auto 8px");
  await expect(section).toHaveCSS("margin-top", "-4px");
  await expect(section).toHaveCSS("margin-bottom", "8px");
  await field("Padding").fill("-2px");
  await expect(field("Padding")).toHaveAttribute("aria-invalid", "true");
  await field("Padding").fill("8px 1rem");
  await expect(section).toHaveCSS("padding-top", "8px");
  await expect(section).toHaveCSS("padding-left", "16px");

  await page.getByRole("combobox", { name: "Overflow", exact: true }).selectOption("hidden");
  await expect(section).toHaveCSS("overflow", "hidden");
  await page.getByRole("combobox", { name: "Position", exact: true }).selectOption("absolute");
  await openAdvanced(page, "Position & stacking");
  await field("Inset").fill("70px auto auto 12px");
  await expect(section).toHaveCSS("position", "absolute");
  await expect(section).toHaveCSS("top", "70px");
  await expect(section).toHaveCSS("left", "12px");
  await field("Z-index").fill("3");
  await expect(section).toHaveCSS("z-index", "3");
  await field("Z-index").fill("2.5");
  await expect(field("Z-index")).toHaveAttribute("aria-invalid", "true");
  await expect(section).toHaveCSS("z-index", "3");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(section).toHaveCSS("z-index", "auto");
});

test("Image Layout overrides fill the padded frame and reset to the wider breakpoint", async ({ page }) => {
  const image = page.locator('article [data-node-id][aria-label="Hero"] [data-node-id][aria-label="Image"]');
  const surface = image.locator("[data-image-surface]");
  const selectImage = async () => {
    const id = await image.getAttribute("data-node-id");
    await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Image", exact: true }).click();
  };
  const desktop = page.getByRole("button", { name: "Desktop viewport" });
  const tablet = page.getByRole("button", { name: "Tablet viewport" });
  const mobile = page.getByRole("button", { name: "Mobile viewport" });
  const width = page.getByRole("textbox", { name: "Width", exact: true });
  const resetWidth = restoreStyle(page, "Width");

  await selectImage();
  await openAdvanced(page, "Layout & size");
  await expect(page.getByRole("combobox", { name: "Display", exact: true })).toBeVisible();
  await openAdvanced(page, "Spacing");
  await width.fill("240px");
  await page.getByRole("textbox", { name: "Padding", exact: true }).fill("12px");
  await expect(surface).toHaveCSS("width", "216px");
  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await expect(width).toHaveValue("240px");
  await expect(resetWidth).toHaveCount(0);
  await width.fill("180px");
  await expect(surface).toHaveCSS("width", "156px");
  await mobile.click();
  await openAdvanced(page, "Layout & size");
  await expect(width).toHaveValue("180px");
  await expect(resetWidth).toHaveCount(0);
  await width.fill("140px");
  await expect(surface).toHaveCSS("width", "116px");
  await desktop.click();
  await expect(image).toHaveCSS("width", "240px");

  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectImage();
  await mobile.click();
  await openAdvanced(page, "Layout & size");
  await expect(image).toHaveCSS("width", "140px");
  await resetWidth.click();
  await expect(image).toHaveCSS("width", "180px");
  await expect(resetWidth).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(image).toHaveCSS("width", "140px");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(image).toHaveCSS("width", "180px");
  await tablet.click();
  await openAdvanced(page, "Layout & size");
  await expect(width).toHaveValue("180px");
  await resetWidth.click();
  await expect(image).toHaveCSS("width", "240px");

  await page.getByText("Our approach", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Layout & size", exact: true })).toBeVisible();
  await expect(stylePanel(page).getByRole("button", { name: "Typography", exact: true })).toBeVisible();
});

test("Heading typography follows the active breakpoint, resets, and survives reload", async ({ page }) => {
  const hero = page.locator('article [data-node-id][aria-label="Hero"]');
  const title = hero.getByText("Spaces for slower living.", { exact: true });
  const titleNode = hero.locator('[data-node-id][aria-label="Heading"]');
  const size = page.getByRole("textbox", { name: "Size", exact: true });
  const sizeControl = stylePanel(page).getByRole("group", { name: "Size", exact: true });
  const reset = restoreStyle(page, "Size");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  const desktop = page.getByRole("button", { name: "Desktop viewport" });
  const tablet = page.getByRole("button", { name: "Tablet viewport" });
  const mobile = page.getByRole("button", { name: "Mobile viewport" });
  const selectHeading = async () => {
    const id = await titleNode.getAttribute("data-node-id");
    await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Heading", exact: true }).click();
  };

  await selectHeading();
  const defaultSize = await title.evaluate((element) => getComputedStyle(element).fontSize);
  await size.fill("24");
  await expect(sizeControl.getByText("Changed on Desktop")).toBeVisible();
  await expect(title).toHaveCSS("font-size", "24px");
  await tablet.click();
  await expect(size).toHaveValue("24");
  await expect(sizeControl.getByText("From Desktop")).toBeVisible();
  await expect(reset).toHaveCount(0);
  await size.fill("20");
  await expect(sizeControl.getByText("Changed on Tablet")).toBeVisible();
  await mobile.click();
  await expect(title).toHaveCSS("font-size", "20px");
  await expect(sizeControl.getByText("From Tablet")).toBeVisible();
  await expect(stylePanel(page).getByText("Heading", { exact: true })).toBeVisible();
  await expect(stylePanel(page).getByRole("group", { name: "Style scope" })).toContainText("Mobile");
  await size.fill("1");
  await size.press("6");
  await expect(title).toHaveCSS("font-size", "16px");
  await expect(sizeControl.getByText("Changed on Mobile")).toBeVisible();
  await undo.click();
  await expect(title).toHaveCSS("font-size", "20px");
  await expect(sizeControl.getByText("From Tablet")).toBeVisible();
  await redo.click();
  await expect(title).toHaveCSS("font-size", "16px");
  await desktop.click();
  await expect(title).toHaveCSS("font-size", "24px");

  await expect(hero.locator("h1")).toHaveText("Spaces for slower living.");
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("combobox", { name: "Heading level" }).selectOption("h3");
  await expect(hero.locator("h3")).toHaveText("Spaces for slower living.");
  await expect(title).toHaveCSS("font-size", "24px");
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();

  await selectHeading();
  await expect(hero.locator("h3")).toHaveText("Spaces for slower living.");
  await mobile.click();
  await expect(size).toHaveValue("16");
  await expect(reset).toHaveAccessibleName("Restore Tablet size · 20 px");
  await size.press("Shift+Tab");
  await expect(reset).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText("Restore Tablet size · 20 px");
  await reset.press("Enter");
  await expect(sizeControl).toBeFocused();
  await expect(size).toHaveValue("20");
  await expect(sizeControl.getByText("From Tablet")).toBeVisible();
  await expect(title).toHaveCSS("font-size", "20px");
  await undo.click();
  await expect(title).toHaveCSS("font-size", "16px");
  await expect(sizeControl.getByText("Changed on Mobile")).toBeVisible();
  await redo.click();
  await expect(title).toHaveCSS("font-size", "20px");
  await expect(sizeControl.getByText("From Tablet")).toBeVisible();
  await tablet.click();
  await expect(reset).toHaveAccessibleName("Restore Desktop size · 24 px");
  await reset.click();
  await expect(title).toHaveCSS("font-size", "24px");
  await expect(sizeControl.getByText("From Desktop")).toBeVisible();
  await mobile.click();
  await expect(title).toHaveCSS("font-size", "24px");
  await expect(sizeControl.getByText("From Desktop")).toBeVisible();
  await undo.click();
  await expect(title).toHaveCSS("font-size", "20px");
  await expect(sizeControl.getByText("From Tablet")).toBeVisible();
  await redo.click();
  await expect(title).toHaveCSS("font-size", "24px");
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectHeading();
  for (const viewport of [tablet, mobile]) {
    await viewport.click();
    await expect(size).toHaveValue("24");
    await expect(title).toHaveCSS("font-size", "24px");
    await expect(sizeControl.getByText("From Desktop")).toBeVisible();
    await expect(reset).toHaveCount(0);
  }
  await desktop.click();
  await expect(reset).toHaveAccessibleName("Restore default · Size");
  await reset.click();
  await expect(title).toHaveCSS("font-size", defaultSize);
});

test("Text and Button typography updates owned preview text and the heading stays sticky", async ({ page }) => {
  const hero = page.locator('article [data-node-id][aria-label="Hero"]');
  const section = page.locator('article [data-node-id][aria-label="Content + media"]');
  const copy = section.locator('[data-node-id][aria-label="Description"] p');
  const label = hero.locator('[data-node-id][aria-label="CTA button"] > span');
  const typography = stylePanel(page).getByRole("button", { name: "Typography", exact: true });
  const field = (name: string) => page.getByRole("textbox", { name, exact: true });
  const option = (name: string) => page.getByRole("combobox", { name, exact: true });
  const selectLayer = async (node: ReturnType<Page["locator"]>, name: string) => {
    const id = await node.getAttribute("data-node-id");
    await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name, exact: true }).click();
  };

  await selectLayer(section, "Content + media");
  await expect(typography).toHaveCount(0);
  await selectLayer(copy.locator(".."), "Description");
  await expect(typography).toBeVisible();
  await expect(page.getByRole("button", { name: "Appearance", exact: true })).toBeVisible();

  const scroll = stylePanel(page).locator('[data-slot="scroll-area-viewport"]');
  const divider = page.locator('#inspector').locator('xpath=preceding-sibling::*[@role="separator"][1]');
  await divider.press("End");
  await expect.poll(() => page.locator("#inspector").evaluate((panel) => panel.clientWidth)).toBe(240);
  const textControls = typography.locator("xpath=ancestor::section[1]");
  await expect(textControls.locator(':scope > div > [role="group"]')).toHaveText([
    /^Font/, /^Weight/, /^Size/, /^Line spacing/, /^Letter spacing/, /^Text color/, /^Alignment/, /^Text indent/, /^Word spacing/,
  ]);
  await expect(option("Style")).toHaveCount(0);
  const font = option("Font");
  await font.fill("Geor");
  const georgia = page.getByRole("option", { name: "Georgia" });
  await expect(georgia).toBeInViewport({ ratio: 1 });
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeInViewport({ ratio: 1 });
  expect((await listbox.boundingBox())!.width).toBeLessThanOrEqual(240);
  await expect(font).toBeFocused();
  await font.press("ArrowDown");
  await font.press("Enter");
  await expect(font).toHaveValue("Georgia");
  await option("Weight").selectOption("700");
  const sample = textControls.getByText("Aa Bb Cc", { exact: true });
  await expect(sample).toHaveCSS("font-family", "Georgia, serif");
  await expect(sample).toHaveCSS("font-weight", "700");
  await expect(option("Size unit")).toHaveValue("px");
  await option("Line spacing unit").selectOption("px");
  await field("Line spacing").fill("28");
  await openAdvanced(page, "Typography");
  await field("Letter spacing").fill("-1px");
  await field("Text color").fill("#275d38");
  const right = page.getByRole("button", { name: "Right", exact: true });
  await expect(right).toHaveAttribute("aria-pressed", "false");
  await right.focus();
  await right.press("Space");
  await expect(right).toHaveAttribute("aria-pressed", "true");
  await expect(copy).toHaveCSS("font-family", "Georgia, serif");
  await expect(copy).toHaveCSS("font-weight", "700");
  await expect(copy).toHaveCSS("line-height", "28px");
  await expect(copy).toHaveCSS("letter-spacing", "-1px");
  await expect(copy).toHaveCSS("color", "rgb(39, 93, 56)");
  await expect(copy).toHaveCSS("text-align", "right");
  await field("Text color").fill("not-a-color");
  await expect(field("Text color")).toHaveAttribute("aria-invalid", "true");
  await expect(copy).toHaveCSS("color", "rgb(39, 93, 56)");
  await field("Text color").press("Escape");
  await expect(field("Text color")).toHaveValue("#275d38");
  const picker = page.getByLabel("Pick text color");
  await picker.fill("#884422");
  await expect(field("Text color")).toHaveValue("#884422");
  await expect(copy).toHaveCSS("color", "rgb(136, 68, 34)");
  await field("Size").fill("-2");
  await expect(field("Size")).toHaveAttribute("aria-invalid", "true");
  await field("Size").press("Escape");
  await expect(field("Size")).toHaveValue("");

  await field("Custom font family").fill('"Custom Family", Georgia, serif');
  await field("Custom weight").fill("575");
  await field("Custom style").fill("oblique 12deg");
  await field("Custom size").fill("2ch");
  const tablet = page.getByRole("button", { name: "Tablet viewport" });
  await tablet.click();
  await openAdvanced(page, "Typography");
  await expect(field("Custom font family")).toHaveValue('"Custom Family", Georgia, serif');
  await expect(field("Custom weight")).toHaveValue("575");
  await expect(field("Custom style")).toHaveValue("oblique 12deg");
  await expect(field("Custom size")).toHaveValue("2ch");
  await expect(font).toHaveValue('"Custom Family", Georgia, serif');
  await expect(copy).toHaveCSS("font-weight", "575");
  await expect(copy).toHaveCSS("font-style", "oblique 12deg");
  await expect(restoreStyle(page, "Font")).toHaveCount(0);
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectLayer(copy.locator(".."), "Description");
  await openAdvanced(page, "Typography");
  await expect(field("Custom font family")).toHaveValue('"Custom Family", Georgia, serif');
  await expect(field("Custom size")).toHaveValue("2ch");
  await expect(field("Custom weight")).toHaveValue("575");
  await page.getByRole("button", { name: "Desktop viewport" }).click();

  await selectLayer(label.locator(".."), "CTA button");
  await openAdvanced(page, "Typography");
  await option("Decoration").selectOption("underline");
  await option("Capitalization").selectOption("uppercase");
  await option("Style").selectOption("italic");
  await openAdvanced(page, "Layout & size");
  await field("Width").fill("140px");
  await field("Size").fill("20");
  await option("Wrapping").selectOption("nowrap");
  const singleLineHeight = await label.evaluate((element) => element.clientHeight);
  await option("Wrapping").selectOption("normal");
  await expect.poll(() => label.evaluate((element) => element.clientHeight)).toBeGreaterThan(singleLineHeight);
  await expect(label).toHaveCSS("text-decoration-line", "underline");
  await expect(label).toHaveCSS("text-transform", "uppercase");
  await expect(label).toHaveCSS("font-style", "italic");
  await expect(label).toHaveCSS("white-space", "normal");
  await expect(copy).toHaveCSS("text-transform", "none");

  await divider.press("End");
  await expect.poll(() => page.locator("#inspector").evaluate((panel) => panel.clientWidth)).toBe(240);
  await expect.poll(() => scroll.evaluate((viewport) => viewport.scrollWidth - viewport.clientWidth)).toBe(0);
  await scrollPastHeading(typography);
  await expect(typography.locator("..")).toHaveCSS("position", "sticky");
  await expect(typography).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(typography.locator("..")).not.toHaveCSS("box-shadow", "none");
  await expect.poll(async () => {
    const [header, viewport] = await Promise.all([typography.boundingBox(), scroll.boundingBox()]);
    return Math.abs(header!.y - viewport!.y);
  }).toBeLessThan(2);
});

test("constrained typography reaches heading, paragraph, button label and native input text", async ({ page }) => {
  const headingText = "AV AV AV · A long heading that wraps across several lines when the available space is limited";
  const paragraphText = "CounterrevolutionariesCounterrevolutionaries and a long second phrase for testing mixed text مرحبا بالعالم";
  const buttonText = "Open the complete collection of saved projects";
  const inputText = "Enter the complete name of your organization here";
  const blocks = [
    createBlock("type-heading", "heading", { title: headingText }),
    createBlock("type-paragraph", "text", { body: paragraphText }),
    createBlock("type-button", "button", { buttonLabel: buttonText }),
    createBlock("type-input", "input", { body: inputText }),
  ];
  for (const block of blocks) block.styles = { base: { width: "220px", fontSize: "22px", lineHeight: "24px" } };
  const document = {
    ...emptyDocument,
    pages: [{ id: "studio", name: "Studio", title: "Studio", slug: "studio", rootIds: blocks.map(({ id }) => id),
      nodes: Object.fromEntries(blocks.map(block => [block.id, block])) }],
  };
  await page.evaluate(({ key, document }) => localStorage.setItem(key, JSON.stringify({ document, selectedPageId: "studio" })),
    { key: editorStorageKey, document });
  await page.reload();
  await expect(savedStatus(page)).toBeVisible();

  const selectLayer = (id: string) => page.locator(`[data-layer-node-id="${id}"]`).getByRole("button").first().click();
  const textbox = (name: string) => stylePanel(page).getByRole("textbox", { name, exact: true });
  const choice = (name: string) => stylePanel(page).getByRole("combobox", { name, exact: true });
  const target = (id: string) => page.locator(`article [data-node-id="${id}"]`);
  const desktop = page.getByRole("button", { name: "Desktop viewport" });
  const mobile = page.getByRole("button", { name: "Mobile viewport" });

  await selectLayer("type-heading");
  const heading = target("type-heading").getByRole("heading");
  await expect(choice("Font features")).toHaveCount(0);
  const font = choice("Font");
  await font.fill("Times");
  await font.press("ArrowDown");
  await font.press("Enter");
  await expect(font).toHaveValue("Times New Roman");
  await expect(heading).toHaveCSS("font-family", '"Times New Roman", serif');
  await choice("Font features").selectOption("none");
  await expect(heading).toHaveCSS("font-kerning", "none");
  const pairWidth = () => heading.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.setStart(element.firstChild!, 0);
    range.setEnd(element.firstChild!, 2);
    return range.getBoundingClientRect().width;
  });
  const unkerned = await pairWidth();
  await choice("Font features").selectOption("normal");
  await expect(heading).toHaveCSS("font-kerning", "normal");
  expect(await pairWidth()).toBeLessThan(unkerned);
  await choice("Wrapping").selectOption("balance");
  await expect(heading).toHaveCSS("text-wrap-style", "balance");
  await expect(heading).toHaveCSS("white-space", "pre-wrap");
  await textbox("Line clamp").fill("2");
  await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
  expect(await heading.evaluate(element => element.clientHeight)).toBe(48);
  expect(await heading.evaluate(element => element.scrollHeight)).toBeGreaterThan(48);

  await mobile.click();
  await textbox("Line clamp").fill("1");
  await expect(heading).toHaveCSS("-webkit-line-clamp", "1");
  await desktop.click();
  await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
  await mobile.click();
  await restoreStyle(stylePanel(page), "Line clamp").click();
  await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(heading).toHaveCSS("-webkit-line-clamp", "1");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await mobile.click();
  await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
  await expect(heading).toHaveCSS("font-kerning", "normal");
  await desktop.click();

  await selectLayer("type-paragraph");
  const paragraph = target("type-paragraph").locator("p");
  await choice("Word break").selectOption("break-all");
  await textbox("Text indent").fill("10px");
  await textbox("Word spacing").fill("3px");
  await choice("Language flow").selectOption("rtl");
  await expect(paragraph).toHaveCSS("word-break", "break-all");
  await expect(paragraph).toHaveCSS("text-indent", "10px");
  await expect(paragraph).toHaveCSS("word-spacing", "3px");
  await expect(paragraph).toHaveCSS("direction", "rtl");
  const wrappedHeight = await paragraph.evaluate(element => element.clientHeight);
  await choice("Wrapping").selectOption("nowrap");
  await choice("Text overflow").selectOption("ellipsis");
  await expect(paragraph).toHaveCSS("text-overflow", "ellipsis");
  await expect(paragraph).toHaveCSS("overflow-x", "hidden");
  expect(await paragraph.evaluate(element => element.clientHeight)).toBeLessThan(wrappedHeight);
  expect(await paragraph.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0);

  await selectLayer("type-button");
  await textbox("Line clamp").fill("2");
  const buttonLabel = target("type-button").getByText(buttonText, { exact: true });
  await expect(buttonLabel).toHaveCSS("-webkit-line-clamp", "2");
  expect(await buttonLabel.evaluate(element => element.clientHeight)).toBe(48);
  expect(await buttonLabel.evaluate(element => element.scrollHeight)).toBeGreaterThan(48);
  await textbox("Line clamp").fill("None");
  await choice("Text overflow").selectOption("ellipsis");
  await expect(buttonLabel).toHaveCSS("text-overflow", "ellipsis");
  expect(await buttonLabel.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0);
  await buttonLabel.dblclick();
  await expect(target("type-button").getByRole("textbox")).toHaveJSProperty("tagName", "INPUT");
  await target("type-button").getByRole("textbox").press("Escape");

  await selectLayer("type-input");
  const input = target("type-input").getByRole("textbox");
  for (const name of ["Wrapping", "Word break", "Line clamp"]) {
    await expect(stylePanel(page).getByRole("group", { name, exact: true })).toHaveCount(0);
  }
  await textbox("Text color").fill("#aa3300");
  await textbox("Text color alpha").fill("50");
  await choice("Capitalization").selectOption("uppercase");
  await choice("Text overflow").selectOption("ellipsis");
  await expect(input).toHaveCSS("font-size", "22px");
  await expect(input).toHaveCSS("text-transform", "uppercase");
  await expect(input).toHaveCSS("text-overflow", "ellipsis");
  await expect.poll(() => input.evaluate(element => {
    const color = getComputedStyle(element).color;
    return { translucent: /(?:\/|,) 0\.5\)$/.test(color), placeholder: getComputedStyle(element, "::placeholder").color === color };
  })).toEqual({ translucent: true, placeholder: true });
  await input.fill(inputText);
  await expect(input).toHaveCSS("text-overflow", "clip");
  await input.press("End");
  await expect(input).toHaveJSProperty("selectionStart", inputText.length);
  await expect(input).toHaveValue(inputText);
  await input.blur();
  await expect(input).toHaveCSS("text-overflow", "ellipsis");
});

test("a font can be picked by pointer inside the compact Inspector", async ({ page }) => {
  const heading = page.locator('article [aria-label="Heading"]').first();
  const id = await heading.getAttribute("data-node-id");
  await page.locator(`[data-layer-node-id="${id}"] [data-layer-select]`).click();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole("button", { name: "Open Inspector" }).press("Enter");
  const font = page.getByRole("combobox", { name: "Font", exact: true });
  await font.fill("Geor");
  await page.getByRole("option", { name: "Georgia" }).click();
  await expect(font).toHaveValue("Georgia");
  await expect(heading.locator(":is(h1,h2,h3,h4,h5,h6)")).toHaveCSS("font-family", "Georgia, serif");
});

test("Appearance styles the visible Section, Card, and Button surfaces and is available for plain Text", async ({ page }) => {
  const node = (label: string) => page.locator(`article [data-node-id][aria-label="${label}"]`);
  const section = node("Content + media");
  const inspector = page.getByRole("button", { name: "Appearance", exact: true });
  const field = (name: string) => page.getByRole("textbox", { name, exact: true });
  const option = (name: string) => page.getByRole("combobox", { name, exact: true });
  const insert = (name: string) => page.locator('button[draggable="true"]').filter({ hasText: new RegExp(`^${name}$`) }).click();

  await section.getByRole("button", { name: "Description", exact: true }).click();
  await expect(inspector).toBeVisible();
  await expect(stylePanel(page).getByRole("button", { name: "Typography", exact: true })).toBeVisible();
  const sectionId = await section.getAttribute("data-node-id");
  await page.locator(`[data-layer-node-id="${sectionId}"]`).getByRole("button", { name: "Content + media", exact: true }).click();
  await expect(page.getByRole("group", { name: "Image fit", exact: true })).toHaveCount(0);

  const fill = stylePanel(page).locator('section[data-style-section="Fills"]');
  const addFillButton = fill.getByRole("button", { name: "Add fill", exact: true });
  const addFill = async (type: string) => {
    await addFillButton.press("Enter");
    await page.getByRole("menuitem", { name: type, exact: true }).click();
  };
  const layer = (name: string) => fill.getByRole("button", { name, exact: true });
  const placeSolidBelowImage = async () => {
    await addFill("Solid");
    await layer("Move fill 1 down").click();
  };
  const changeImage = fill.getByRole("button", { name: "Change image", exact: true });
  const imageUrl = fill.getByRole("textbox", { name: "Background image URL" });
  await addFill("Image");
  await expect(imageUrl).toBeFocused();
  await expect(imageUrl).not.toHaveCSS("box-shadow", "none");
  await imageUrl.fill("/prototype/forma-project-1.png");
  await imageUrl.press("Enter");
  await expect(addFillButton).toBeFocused();
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await expect(layer("Image fill 1").locator("span[style*='background-image']")).toHaveCSS("background-image", /forma-project-1\.png/);
  await changeImage.press("Enter");
  await expect(imageUrl).toHaveValue("/prototype/forma-project-1.png");
  await imageUrl.fill("url(javascript:example)");
  await imageUrl.press("Enter");
  await expect(imageUrl).toHaveAttribute("aria-invalid", "true");
  await expect(fill.getByRole("alert")).toContainText("Enter an HTTP or HTTPS image URL");
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await page.route("**/not-an-image.txt", (route) => route.fulfill({ contentType: "text/plain", body: "Text" }));
  await imageUrl.fill("/not-an-image.txt");
  await imageUrl.press("Enter");
  await expect(fill.getByRole("alert")).toContainText("could not be loaded as an image");
  await expect(imageUrl).toBeFocused();
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await imageUrl.press("Escape");
  await expect(changeImage).toBeFocused();
  await expect(imageUrl).toHaveCount(0);

  await placeSolidBelowImage();
  await field("Fill color").fill("rgb(39 93 56 / 80%)");
  await expect(section).toHaveCSS("background-color", "rgba(39, 93, 56, 0.8)");
  await field("Fill color").fill("not-a-color");
  await expect(field("Fill color")).toHaveAttribute("aria-invalid", "true");
  await field("Fill color").press("Escape");
  await expect(field("Fill color")).toHaveValue("rgb(39 93 56 / 80%)");
  const opacity = field("Opacity percentage");
  const slider = page.getByRole("slider", { name: "Opacity slider" });
  await opacity.fill("75");
  await expect(slider).toHaveValue("75");
  await expect(section).toHaveCSS("opacity", "0.75");
  await opacity.fill("150");
  await expect(opacity).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a number from 0 to 100.")).toBeVisible();
  await expect(section).toHaveCSS("opacity", "0.75");
  await opacity.fill("-1");
  await expect(opacity).toHaveAttribute("aria-invalid", "true");
  await opacity.press("Escape");
  await expect(opacity).toHaveValue("75");
  await slider.press("Home");
  await expect(opacity).toHaveValue("0");
  await expect(section).toHaveCSS("opacity", "0");
  await slider.press("End");
  await expect(opacity).toHaveValue("100");
  await expect(section).toHaveCSS("opacity", "1");
  await slider.scrollIntoViewIfNeeded();
  const track = (await slider.boundingBox())!;
  await page.mouse.move(track.x + track.width - 7, track.y + track.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2, { steps: 8 });
  await page.mouse.up();
  const dragged = await slider.inputValue();
  expect(Number(dragged)).toBeGreaterThan(40);
  expect(Number(dragged)).toBeLessThan(60);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(slider).toHaveValue("100");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(slider).toHaveValue(dragged);
  await openAdvanced(page, "Appearance");
  await option("Blend mode").selectOption("multiply");
  await expect(section).toHaveCSS("mix-blend-mode", "multiply");
  const subtle = page.getByRole("button", { name: "Subtle", exact: true });
  await expect(subtle.locator("span[style*='box-shadow']")).not.toHaveCSS("box-shadow", "none");
  await subtle.press("Space");
  await expect(subtle).toHaveAttribute("aria-pressed", "true");
  await openAdvanced(page, "Effects");
  await field("Custom shadow").fill("0 4px 12px rgb(0 0 0 / 30%)");
  await expect(page.getByRole("button", { name: "Subtle", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(section).toHaveCSS("box-shadow", "rgba(0, 0, 0, 0.3) 0px 4px 12px 0px");
  await expect(page.locator(`[data-chrome-for="${sectionId}"]`)).toHaveCSS("outline-width", "2px");

  const scroll = page.locator('[data-slot="scroll-area-viewport"]').filter({ has: inspector });
  const divider = page.locator("#inspector").locator('xpath=preceding-sibling::*[@role="separator"][1]');
  for (let step = 0; step < 5; step++) await divider.press("ArrowRight");
  await expect.poll(() => page.locator("#inspector").evaluate((panel) => panel.clientWidth)).toBeLessThanOrEqual(241);
  await expect.poll(() => scroll.evaluate((viewport) => viewport.scrollWidth - viewport.clientWidth)).toBe(0);
  await scrollPastHeading(inspector);
  await expect(inspector.locator("..")).toHaveCSS("position", "sticky");
  await expect(inspector.locator("..")).not.toHaveCSS("box-shadow", "none");
  await expect.poll(async () => {
    const [header, viewport] = await Promise.all([inspector.boundingBox(), scroll.boundingBox()]);
    return Math.abs(header!.y - viewport!.y);
  }).toBeLessThan(2);

  await page.getByRole("button", { name: "Tablet viewport" }).click();
  await layer("Solid fill 2").click();
  await expect(field("Fill color")).toHaveValue("rgb(39 93 56 / 80%)");
  await openAdvanced(page, "Effects");
  await expect(field("Custom shadow")).toHaveValue("0 4px 12px rgb(0 0 0 / 30%)");
  await layer("Image fill 1").click();
  await changeImage.click();
  await imageUrl.fill("/prototype/forma-project-2.png");
  await imageUrl.press("Enter");
  await expect(section).toHaveCSS("background-image", /forma-project-2\.png/);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(section).toHaveCSS("background-image", /forma-project-2\.png/);
  await layer("Remove fill 1").click();
  await expect(addFillButton).toBeFocused();
  await expect(section).toHaveCSS("background-image", "none");
  await restoreStyle(page, "Background fills").click();
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await opacity.fill("60");
  await expect(section).toHaveCSS("opacity", "0.6");
  await page.getByRole("button", { name: "Mobile viewport" }).click();
  await expect(opacity).toHaveValue("60");
  await opacity.fill("25");
  await expect(section).toHaveCSS("opacity", "0.25");
  await restoreStyle(page, "Opacity").click();
  await expect(opacity).toHaveValue("60");
  await page.getByRole("button", { name: "Desktop viewport" }).click();
  await expect(opacity).toHaveValue(dragged);
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await page.locator(`[data-layer-node-id="${sectionId}"]`).getByRole("button", { name: "Content + media", exact: true }).click();
  await expect(section).toHaveCSS("background-image", /forma-project-1\.png/);
  await expect(page.getByRole("group", { name: "Shadow", exact: true }).getByText("Custom shadow", { exact: true })).toBeVisible();
  await layer("Solid fill 2").click();
  await expect(field("Fill color")).toHaveValue("rgb(39 93 56 / 80%)");
  await openAdvanced(page, "Effects");
  await expect(field("Custom shadow")).toHaveValue("0 4px 12px rgb(0 0 0 / 30%)");

  await insert("Card");
  const card = node("Card").getByText("Card title", { exact: true }).locator("xpath=ancestor::div[@data-slot='card']");
  await addFill("Image");
  await imageUrl.fill("/prototype/forma-project-3.png");
  await imageUrl.press("Enter");
  await expect(card).toHaveCSS("background-image", /forma-project-3\.png/);
  await placeSolidBelowImage();
  await page.locator('input[type="color"]').and(page.getByLabel("Pick fill color")).fill("#f5eee0");
  await page.getByRole("button", { name: "Add border or outline" }).click();
  await page.getByRole("menuitem", { name: "Border", exact: true }).click();
  await option("Border style").selectOption("dashed");
  await field("Border width in pixels").fill("4");
  await page.locator('input[type="color"]').and(page.getByLabel("Border color")).fill("#275d38");
  await field("Corner radius in pixels").fill("20");
  await expect(card).toHaveCSS("background-color", "rgb(245, 238, 224)");
  await expect(card).toHaveCSS("border-top-width", "4px");
  await expect(card).toHaveCSS("border-top-style", "dashed");
  await expect(card).toHaveCSS("border-top-color", "rgb(39, 93, 56)");
  await expect(card).toHaveCSS("border-top-left-radius", "20px");
  await page.getByRole("button", { name: "Separate", exact: true }).click();
  await field("Top right radius in pixels").fill("8");
  await expect(card).toHaveCSS("border-top-right-radius", "8px");
  await expect(card).toHaveCSS("border-top-left-radius", "20px");
  await option("Border style").selectOption("none");
  await expect(card).toHaveCSS("border-top-width", "0px");

  await insert("Button");
  const button = node("Button").locator(":scope > span");
  await addFill("Solid");
  await field("Fill color").fill("rebeccapurple");
  await field("Corner radius in pixels").fill("22");
  await expect(button).toHaveCSS("background-color", "rgb(102, 51, 153)");
  await expect(button).toHaveCSS("border-top-left-radius", "22px");
  const alpha = field("Fill color alpha percentage");
  await alpha.fill("0");
  await expect(button).toHaveCSS("background-color", /\/ 0\)/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open Inspector" }).click();
  await expect(alpha).toHaveValue("0");
  await addFill("Image");
  await expect(imageUrl).toBeFocused();
  await expect.poll(() => scroll.evaluate((viewport) => viewport.scrollWidth - viewport.clientWidth)).toBe(0);
  await imageUrl.press("Escape");
  await expect(addFillButton).toBeFocused();
});

test("Image appearance inherits across breakpoints and keeps edits and resets through reload and undo", async ({ page }) => {
  const image = page.locator('article [data-node-id][aria-label="Hero"] [data-node-id][aria-label="Image"]');
  const asset = image.locator("img");
  const selectImage = async () => {
    const id = await image.getAttribute("data-node-id");
    await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: "Image", exact: true }).click();
  };
  const field = (name: string) => page.getByRole("textbox", { name, exact: true });
  const position = field("Exact image position");
  const resetPosition = restoreStyle(page, "Image position");
  const fit = (name: string) => page.getByRole("group", { name: "Image fit options" }).getByRole("button", { name, exact: true });
  const viewport = (name: string) => page.getByRole("button", { name: `${name} viewport` }).click();
  await page.route("**/portrait-framing.svg", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="640"><rect width="240" height="640" fill="teal"/><circle cx="120" cy="140" r="80" fill="gold"/></svg>',
  }));

  await selectImage();
  await page.getByRole("button", { name: "Edit image", exact: true }).click();
  const replace = page.getByRole("dialog", { name: "Replace image" });
  await replace.getByRole("textbox", { name: "Image URL" }).fill("/portrait-framing.svg");
  await replace.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(asset).toBeVisible();
  await expect.poll(() => asset.evaluate((img: HTMLImageElement) => img.naturalHeight / img.naturalWidth)).toBeGreaterThan(1);
  await expect.poll(() => asset.evaluate((img) => img.clientWidth / img.clientHeight)).toBeGreaterThan(1);
  const sample = (choice: string) => fit(choice).locator("span[aria-hidden]");
  await expect(sample("Fit")).toHaveCSS("background-size", "contain");
  await expect(sample("Crop")).toHaveCSS("background-size", "cover");
  await expect(sample("Fit")).toHaveCSS("background-image", await sample("Crop").evaluate((el) => getComputedStyle(el).backgroundImage));
  expect(await sample("Fit").evaluate((el) => [el.clientWidth, el.clientHeight]))
    .toEqual(await sample("Crop").evaluate((el) => [el.clientWidth, el.clientHeight]));
  await fit("Fit").press("Enter");
  await page.getByRole("combobox", { name: "Image position", exact: true }).selectOption("left top");
  await openAdvanced(page, "Framing");
  await expect(position).toHaveValue("left top");
  await field("Corner radius in pixels").fill("18");
  await expect(asset).toHaveCSS("object-fit", "contain");
  await expect(asset).toHaveCSS("object-position", "0% 0%");
  await expect(image.locator("[data-image-surface]")).toHaveCSS("border-top-left-radius", "18px");
  await expect(restoreStyle(page, "Image fit")).toHaveAccessibleName("Restore default image fit · cover");
  await expect(resetPosition).toHaveAccessibleName("Restore default image position · 50% 50%");

  await viewport("Tablet");
  await expect(resetPosition).toHaveCount(0);
  await fit("Crop").click();
  await openAdvanced(page, "Framing");
  await position.fill("25% 75%");
  await viewport("Mobile");
  await expect(asset).toHaveCSS("object-fit", "cover");
  await expect(asset).toHaveCSS("object-position", "25% 75%");
  await openAdvanced(page, "Framing");
  await fit("Original").click();
  await expect(asset).toHaveCSS("object-fit", "none");
  await restoreStyle(page, "Image fit").click();
  await expect(asset).toHaveCSS("object-fit", "cover");
  await position.fill("right bottom");
  await expect(asset).toHaveCSS("object-position", "100% 100%");
  await viewport("Desktop");
  await expect(asset).toHaveCSS("object-fit", "contain");
  await expect(asset).toHaveCSS("object-position", "0% 0%");

  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectImage();
  await viewport("Mobile");
  await openAdvanced(page, "Framing");
  await expect(position).toHaveValue("right bottom");
  await resetPosition.click();
  await expect(asset).toHaveCSS("object-position", "25% 75%");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(asset).toHaveCSS("object-position", "100% 100%");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectImage();
  await viewport("Mobile");
  await expect(asset).toHaveCSS("object-position", "25% 75%");
  await expect(resetPosition).toHaveCount(0);
});
