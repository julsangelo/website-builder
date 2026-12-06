import { openAdvanced, restoreStyle, stylePanel } from "./inspector-controls";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { type PageDocument, type SiteDocument } from "../src/lib/builder-document";
import { buildSection, createBlock, sectionPresets } from "../src/lib/builder-presets";
import { editorStorageKey, emptyDocument } from "../src/lib/builder-storage";

const preview = (page: Page, id: string) => page.locator(`article [data-node-id="${id}"]`);
const row = (page: Page, id: string) => page.locator(`[data-layer-node-id="${id}"]`);
const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page | Locator, name: string) => page.getByRole("textbox", { name, exact: true });
const savedStatus = (page: Page) => page.getByRole("status").filter({ hasText: /^All changes saved$/ });

function fixture(presets = ["hero", "content-media"], extraCount = 0) {
  const studio: PageDocument = { id: "studio", name: "Studio", title: "Studio", slug: "studio", rootIds: [], nodes: {} };
  for (const name of presets) {
    const preset = sectionPresets.find(({ id }) => id === name)!;
    let sequence = 0;
    const { node, descendants } = buildSection(preset, () => `${name}-${sequence++}`);
    studio.rootIds.push(node.id);
    Object.assign(studio.nodes, { [node.id]: node, ...descendants });
  }
  for (let index = 0; index < extraCount; index++) {
    const node = createBlock(`extra-${index}`, "heading");
    studio.rootIds.push(node.id);
    studio.nodes[node.id] = node;
  }
  const second: PageDocument = { id: "about", name: "About", title: "About", slug: "about", rootIds: [], nodes: {} };
  return { studio, second };
}

async function openEditor(page: Page, pages: PageDocument[], version: 2 | 3 = 3) {
  await page.addInitScript(({ key, document }) => {
    if (localStorage.getItem(key) === null) {
      localStorage.setItem(key, JSON.stringify({ document, selectedPageId: "studio" }));
    }
  }, { key: editorStorageKey, document: { ...emptyDocument, pages, version } });
  await page.goto("/");
  await expect(savedStatus(page)).toBeVisible();
}

async function stored(page: Page) {
  await expect(savedStatus(page)).toBeVisible();
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as {
    document: SiteDocument;
    selectedPageId: string;
  }, editorStorageKey);
}

async function resizeInspector(page: Page, width: number) {
  const panel = page.locator("#inspector");
  const divider = panel.locator('xpath=preceding-sibling::*[@role="separator"][1]');
  const panelWidth = () => panel.evaluate((element) => element.clientWidth);
  if (width === 240) {
    await divider.press("End");
  } else {
    const bounds = (await divider.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const delta = (await panelWidth()) - width;
    if (delta) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + delta, y);
      await page.mouse.up();
    }
  }
  await expect.poll(panelWidth).toBe(width);
}

async function dragOver(page: Page, source: Locator, target: Locator, targetFraction = 0.5) {
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = to.x + to.width / 2;
  const y = to.y + to.height * targetFraction;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 10 });
  await page.mouse.move(x + 1, y);
}

const viewports = ["Desktop", "Tablet", "Mobile"] as const;

test("Border and outline style the visible surfaces independently of editor chrome", async ({ page }) => {
  const { studio } = fixture([]);
  const action = createBlock("action", "button", { buttonLabel: "Save changes" });
  const divider = createBlock("rule", "divider");
  const input = createBlock("field", "input", { body: "Email address" });
  for (const [node, label] of [[action, "Action"], [divider, "Rule"], [input, "Field"]] as const) {
    node.metadata = { label };
    studio.nodes[node.id] = node;
    studio.rootIds.push(node.id);
  }
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const select = (name: string) => panel.getByRole("combobox", { name, exact: true });
  const add = async (name: "Border" | "Outline") => {
    await button(panel, "Add border or outline").click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  const surface = (id: string) => preview(page, id).locator("[data-style-surface]");
  await button(row(page, action.id), "Action").click();
  await expect(panel.getByText("No borders or outline")).toBeVisible();
  await add("Border");
  await select("Sides").selectOption("Bottom");
  await select("Border style").selectOption("dashed");
  await field(panel, "Border width in pixels").fill("5");
  await panel.getByLabel("Pick border color").fill("#275d38");
  await button(panel, "Separate").click();
  const corners = [["Top left", "4"], ["Top right", "8"], ["Bottom right", "12"], ["Bottom left", "16"]] as const;
  for (const [corner, radius] of corners) {
    await field(panel, corner + " radius in pixels").fill(radius);
    await expect(surface(action.id)).toHaveCSS("border-" + corner.toLowerCase().replace(" ", "-") + "-radius", radius + "px");
  }
  await add("Outline");
  await select("Outline style").selectOption("solid");
  await field(panel, "Outline width").fill("3px");
  await field(panel, "Outline offset").fill("6px");
  await field(panel, "Outline color").fill("rgb(173 66 20 / 60%)");
  const label = surface(action.id);
  await expect(label).toHaveCSS("border-bottom-width", "5px");
  await expect(label).toHaveCSS("border-bottom-style", "dashed");
  await expect(label).toHaveCSS("border-bottom-color", "rgb(39, 93, 56)");
  for (const edge of ["top", "right", "left"]) await expect(label).toHaveCSS("border-" + edge + "-color", "rgba(0, 0, 0, 0)");
  await expect(label).toHaveCSS("outline-width", "3px");
  await expect(label).toHaveCSS("outline-offset", "6px");
  await expect(label).toHaveCSS("outline-color", "rgba(173, 66, 20, 0.6)");
  const ring = page.locator('[data-chrome-for="action"]');
  await expect(ring).toHaveCSS("outline-width", "2px");
  await expect(ring).toHaveCSS("outline-offset", "2px");
  await button(page, "Tablet viewport").click();
  await select("Sides").selectOption("Bottom");
  await panel.getByLabel("Pick border color").fill("#123456");
  await expect(label).toHaveCSS("border-bottom-color", "rgb(18, 52, 86)");
  await restoreStyle(panel, "Border color").click();
  await expect(label).toHaveCSS("border-bottom-color", "rgb(39, 93, 56)");
  await button(page, "Desktop viewport").click();

  await button(row(page, divider.id), "Rule").click();
  await expect(ring).toHaveCount(0);
  await expect(label).toHaveCSS("outline-offset", "6px");
  await add("Border");
  await select("Sides").selectOption("Top");
  await select("Border style").selectOption("dotted");
  await field(panel, "Border width in pixels").fill("4");
  await panel.getByLabel("Pick border color").fill("#ad4214");
  const rule = preview(page, divider.id).locator("[data-slot=separator]");
  await expect(rule).toHaveCSS("border-top-width", "4px");
  await expect(rule).toHaveCSS("border-top-style", "dotted");
  await expect(rule).toHaveCSS("border-top-color", "rgb(173, 66, 20)");
  await expect(rule).toHaveCSS("height", "4px");

  await button(row(page, input.id), "Field").click();
  await add("Outline");
  await select("Outline style").selectOption("dashed");
  await field(panel, "Outline offset").fill("-2px");
  await field(panel, "Opacity percentage").fill("65");
  await select("Blend mode").selectOption("multiply");
  const control = preview(page, input.id).getByRole("textbox", { name: "Email address" });
  await control.fill("studio@example.com");
  await expect(control).toHaveValue("studio@example.com");
  await expect(control).toBeFocused();
  await expect(control).toHaveCSS("outline-style", "dashed");
  await expect(control).toHaveCSS("outline-offset", "-2px");
  await expect(control).toHaveCSS("opacity", "0.65");
  await expect(control).toHaveCSS("mix-blend-mode", "multiply");
});

test("Appearance composites paint and content separately and hides a subtree only on the selected device", async ({ page }) => {
  const { studio } = fixture([]);
  const parent = createBlock("parent", "stack");
  parent.metadata = { label: "Parent", appearance: "preset-form" };
  parent.styles.base = { display: "grid", backgroundColor: "#e2dbc9" };
  const child = createBlock("child", "button", { buttonLabel: "Labeled surface" });
  child.metadata = { label: "Child" };
  child.styles.base = { backgroundColor: "#663399" };
  parent.childIds = [child.id];
  child.parentId = parent.id;
  studio.rootIds = [parent.id];
  studio.nodes = { [parent.id]: parent, [child.id]: child };
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const selectLayer = (id: string, name: string) => button(row(page, id), name).click();
  await selectLayer(child.id, "Child");
  const label = preview(page, child.id).getByText("Labeled surface");
  const alpha = field(panel, "Fill color alpha percentage");
  const originalTextColor = await label.evaluate(element => getComputedStyle(element).color);
  await alpha.fill("40");
  await expect(label).toHaveCSS("background-color", /0\.4\)|\/ 0\.4\)/);
  await expect(label).toHaveCSS("color", originalTextColor);
  await expect(label).toHaveCSS("opacity", "1");
  const translucentFill = await label.screenshot();
  await alpha.fill("100");
  await field(panel, "Opacity percentage").fill("40");
  await expect(label).toHaveCSS("background-color", "rgb(102, 51, 153)");
  await expect(label).toHaveCSS("opacity", "0.4");
  await expect(label).toHaveCSS("background-blend-mode", "normal");
  const translucentElement = await label.screenshot();
  expect(translucentElement.equals(translucentFill)).toBe(false);
  await panel.getByRole("combobox", { name: "Blend mode", exact: true }).selectOption("multiply");
  await expect(label).toHaveCSS("mix-blend-mode", "multiply");
  await expect(label).toHaveCSS("background-blend-mode", "normal");
  expect((await label.screenshot()).equals(translucentElement)).toBe(false);

  await selectLayer(parent.id, "Parent");
  const parentFrame = preview(page, parent.id);
  const height = await parentFrame.evaluate(element => element.getBoundingClientRect().height);
  const visibility = panel.getByRole("combobox", { name: "Visibility", exact: true });
  await visibility.selectOption("hidden");
  await expect(label).toBeHidden();
  await expect.poll(() => parentFrame.evaluate(element => element.getBoundingClientRect().height)).toBe(height);
  await restoreStyle(panel, "Visibility").click();
  await expect(label).toBeVisible();
  await panel.getByRole("switch", { name: "Hide on Desktop" }).check();
  await expect(parentFrame).toHaveCount(0);
  await selectLayer(child.id, "Child");
  await expect(panel.getByText("Hidden on the canvas because an ancestor layer is hidden.")).toBeVisible();
  await expect(button(row(page, child.id), "Child")).toHaveAttribute("aria-current", "true");
  for (const device of ["Tablet", "Mobile"]) {
    await button(page, device + " viewport").click();
    await expect(parentFrame).toHaveCSS("display", "grid");
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS("opacity", "0.4");
  }
  await button(page, "Desktop viewport").click();
  await expect(parentFrame).toHaveCount(0);
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await selectLayer(parent.id, "Parent");
  await expect(panel.getByRole("switch", { name: "Hide on Desktop" })).toBeChecked();
  await button(row(page, parent.id), "Hide Parent").click();
  await button(panel, "Reset hide on Desktop").click();
  await expect(panel.getByRole("switch", { name: "Hide on Desktop" })).not.toBeChecked();
  for (const device of viewports) {
    await button(page, device + " viewport").click();
    await expect(parentFrame).toHaveCount(0);
  }
  const savedParent = (await stored(page)).document.pages[0].nodes[parent.id];
  expect(savedParent.visible).toBe(false);
  expect(savedParent.hiddenAt).toBeUndefined();
  await button(row(page, parent.id), "Show Parent").click();
  await expect(label).toBeVisible();
});

test("a wrapping Box becomes a named Grid and retains child placement across moves and breakpoints", async ({ page, context }) => {
  const { studio } = fixture([]);
  const box = createBlock("layout-box", "box");
  box.metadata = { label: "Layout box", appearance: "preset-card" };
  box.styles.base = { width: "210px", height: "160px", padding: 0, borderWidth: 0, gap: "2rem" };
  const flex = createBlock("flex-parent", "stack");
  flex.metadata = { label: "Other parent", appearance: "preset-links" };
  const nativeGrid = createBlock("native-grid", "grid");
  nativeGrid.metadata = { label: "Native grid" };
  const children = ["One", "Two", "Three"].map(label => {
    const child = createBlock(label, "button", { buttonLabel: label });
    child.metadata = { label };
    child.parentId = box.id;
    child.styles.base = { width: "90px", height: "32px" };
    return child;
  });
  box.childIds = children.map(child => child.id);
  studio.rootIds = [box.id, flex.id, nativeGrid.id];
  for (const node of [box, flex, nativeGrid, ...children]) studio.nodes[node.id] = node;
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const select = (name: string) => panel.getByRole("combobox", { name, exact: true });
  const input = (name: string) => field(panel, name);
  const frame = preview(page, box.id);
  const child = preview(page, "Three");
  const choose = (id: string) => button(row(page, id), String(studio.nodes[id].metadata!.label)).click();
  const gridFields = () => panel.getByRole("group", { name: "Grid layout", exact: true }).locator("[data-properties]")
    .evaluateAll(fields => fields.map(el => el.getAttribute("data-properties")));
  const childOrder = async () => {
    expect(await frame.locator(":scope > [data-node-id]").evaluateAll(items => items.map(el => el.getAttribute("data-node-id")))).toEqual(box.childIds);
    expect((await stored(page)).document.pages[0].nodes[box.id].childIds).toEqual(box.childIds);
    expect(await page.locator("[data-layer-node-id]").evaluateAll(items => items.map(el => el.getAttribute("data-layer-node-id"))
      .filter(id => ["One", "Two", "Three"].includes(id!)))).toEqual(box.childIds);
  };
  const moveChild = async (target: string) => {
    await button(row(page, "Three"), "Move Three").click();
    const dialog = page.getByRole("dialog", { name: "Move Three" });
    await dialog.getByLabel("Destination layer").selectOption(target);
    await dialog.getByLabel("Position").selectOption("inside");
    await button(dialog, "Move layer").click();
    await expect(preview(page, target).locator(':scope > [data-node-id="Three"]')).toHaveCount(1);
  };

  await choose(nativeGrid.id);
  await openAdvanced(page);
  const nativeFields = await gridFields();
  await choose(box.id);
  await expect(panel.getByRole("group", { name: "Grid item", exact: true })).toHaveCount(0);
  await select("Display").selectOption("flex");
  await openAdvanced(page);
  await select("Direction").selectOption("row");
  await expect(select("Align content")).toHaveCount(0);
  await select("Wrap").selectOption("wrap");
  await select("Justify content").selectOption("start");
  await select("Align items").selectOption("start");
  await select("Align content").selectOption("start");
  await input("Row gap").fill("9px");
  await expect(select("Column gap unit")).toHaveValue("rem");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => navigator.clipboard.writeText("16px"));
  await input("Column gap").press("Control+a");
  await input("Column gap").press("Control+v");
  await expect(select("Column gap unit")).toHaveValue("px");
  await expect(frame).toHaveCSS("gap", "9px 16px");
  await expect.poll(() => frame.evaluate(el => {
    const [a, b, c] = Array.from(el.querySelectorAll(":scope > [data-node-id]"), node => node.getBoundingClientRect());
    const scale = el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).width);
    return [Math.round((b.left - a.right) / scale), Math.round((c.top - a.bottom) / scale)];
  })).toEqual([16, 9]);
  await select("Align content").selectOption("end");
  await expect.poll(() => frame.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    const scale = bounds.width / parseFloat(getComputedStyle(el).width);
    return Math.round((el.querySelector("[data-node-id]")!.getBoundingClientRect().top - bounds.top) / scale);
  })).toBe(87);
  await select("Align content").selectOption("start");

  await choose("Three");
  await input("Grow").fill("0.5");
  await input("Shrink").fill("0");
  await input("Basis").fill("72px");
  await select("Align self").selectOption("center");
  await input("Order").fill("-2");
  await expect(child).toHaveCSS("flex-basis", "72px");
  await expect(child).toHaveCSS("order", "-2");
  await expect.poll(() => child.evaluate(el => el.getBoundingClientRect().left < el.parentElement!.firstElementChild!.getBoundingClientRect().left)).toBe(true);
  await childOrder();
  await choose(box.id);
  await select("Display").selectOption("grid");
  await openAdvanced(page);
  expect(await gridFields()).toEqual(nativeFields);
  await expect(select("Direction")).toHaveCount(0);
  await input("Grid columns").fill("70px 100px");
  await input("Grid rows").fill("44px");
  await input("Auto columns").fill("40px");
  await input("Auto rows").fill("54px");
  await select("Auto flow").selectOption("row dense");
  await select("Justify items").selectOption("start");
  await input("Areas").fill("header header\nheader .");
  await expect(input("Areas")).toHaveAttribute("aria-invalid", "true");
  await input("Areas").fill("header header\n.");
  await expect(input("Areas")).toHaveAttribute("aria-invalid", "true");
  await input("Areas").fill(". header");
  await input("Areas").press("Tab");
  await expect(frame).toHaveCSS("grid-template-areas", '". header"');
  await expect(input("Gap X")).toHaveValue("16");
  await expect(input("Gap Y")).toHaveValue("9");
  await select("Display").selectOption("block");
  await expect(input("Areas")).toHaveCount(0);
  await expect(input("Gap Y")).toHaveCount(0);
  await select("Display").selectOption("grid");
  await expect(frame).toHaveCSS("grid-template-areas", '". header"');

  await choose("Three");
  await select("Display").selectOption("grid");
  await expect(input("Areas")).toHaveCount(0);
  await select("Position").selectOption("absolute");
  await expect(select("Area")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(input("Grow")).toHaveCount(0);
  await expect(child).toHaveCSS("order", "0");
  await input("Column").fill("3 / span 1");
  await input("Row").fill("2");
  await expect(child).toHaveCSS("grid-row-start", "2");
  await expect(frame).toHaveCSS("grid-template-columns", "70px 100px 40px");
  await expect(frame).toHaveCSS("grid-template-rows", "44px 54px");
  await select("Area").selectOption("header");
  await expect(child).toHaveCSS("grid-area", "header");
  await button(page, "Undo").click();
  await expect(child).toHaveCSS("grid-column", "3 / span 1");
  await expect(child).toHaveCSS("grid-row-start", "2");
  await button(page, "Redo").click();
  await select("Justify self").selectOption("end");
  await expect.poll(() => child.evaluate(el => {
    const box = el.parentElement!.getBoundingClientRect();
    const scale = box.width / parseFloat(getComputedStyle(el.parentElement!).width);
    return Math.round((el.getBoundingClientRect().right - box.left) / scale);
  })).toBe(186);
  await childOrder();
  await moveChild(flex.id);
  await choose("Three");
  await expect(input("Column")).toHaveCount(0);
  await expect(input("Grow")).toHaveValue("0.5");
  await expect(input("Shrink")).toHaveValue("0");
  await expect(input("Basis")).toHaveValue("72px");
  await expect(select("Align self")).toHaveValue("center");
  await expect(child).toHaveCSS("order", "-2");
  await moveChild(box.id);
  await choose("Three");
  await expect(select("Area")).toHaveValue("header");
  await expect(child).toHaveCSS("justify-self", "end");
  await childOrder();

  await button(page, "Mobile viewport").click();
  await choose(box.id);
  await select("Display").selectOption("flex");
  await openAdvanced(page);
  await input("Row gap").fill("21px");
  await expect(frame).toHaveCSS("gap", "21px 16px");
  await button(page, "Undo").click();
  await expect(frame).toHaveCSS("gap", "9px 16px");
  await button(page, "Redo").click();
  await expect(frame).toHaveCSS("gap", "21px 16px");
  await restoreStyle(panel, "Row gap").click();
  await expect(frame).toHaveCSS("gap", "9px 16px");
  await button(page, "Undo").click();
  await expect(frame).toHaveCSS("gap", "21px 16px");
  await choose("Three");
  await expect(input("Basis")).toHaveValue("72px");
  await expect(select("Area")).toHaveCount(0);
  expect((await stored(page)).document.pages[0].nodes[box.id].styles.mobile).toMatchObject({ display: "flex", rowGap: "21px" });
  await page.reload();
  await expect(savedStatus(page)).toBeVisible();
  await button(page, "Mobile viewport").click();
  await expect(button(page, "Mobile viewport")).toHaveAttribute("aria-pressed", "true");
  await expect(frame).toHaveCSS("display", "flex");
  await expect(frame).toHaveCSS("gap", "21px 16px");
  await button(page, "Desktop viewport").click();
  await expect(frame).toHaveCSS("gap", "9px 16px");
  await expect(child).toHaveCSS("grid-area", "header");
  await childOrder();
  expect((await stored(page)).document.pages[0].nodes.One.styles).toEqual(children[0].styles);
});

for (const inspector of ["default", "minimum", "compact"] as const) {
  test(`Style walkthrough works in the ${inspector} inspector`, async ({ page }) => {
    const compact = inspector === "compact";
    if (compact) await page.setViewportSize({ width: 320, height: 700 });
    const { studio } = fixture([]);
    const card = createBlock("walkthrough-card", "box");
    card.content = {};
    card.metadata = { label: "Walkthrough card", appearance: "preset-card" };
    card.styles.base = { display: "flex", flexDirection: "column", width: "clamp(220px, 90%, 480px)", padding: "0px" };
    const first = createBlock("first-action", "button", { buttonLabel: "First action" });
    const second = createBlock("second-action", "button", { buttonLabel: "Second action" });
    const wrapper = createBlock("heading-container", "box");
    const heading = createBlock("walkthrough-heading", "heading", { title: "Nested heading", headingLevel: "h2" });
    const headingName = "Nested heading for the layout walkthrough";
    heading.metadata = { label: headingName };
    heading.styles = { base: { fontSize: "24px", fontFamily: "Georgia, serif" }, tablet: { fontSize: "20px" } };
    card.childIds = [first.id, second.id];
    first.parentId = second.parentId = card.id;
    wrapper.childIds = [heading.id];
    heading.parentId = wrapper.id;
    studio.rootIds = [card.id, wrapper.id];
    for (const node of [card, first, second, wrapper, heading]) studio.nodes[node.id] = node;
    await openEditor(page, [studio]);

    const panel = stylePanel(page);
    const scroll = panel.locator('[data-slot="scroll-area-viewport"]');
    const compactInspector = page.getByRole("dialog", { name: "Inspector" });
    const openInspector = async () => {
      if (compact) await button(page, "Open Inspector").press("Enter");
    };
    const closeInspector = async () => {
      if (compact) await button(compactInspector, "Close").press("Enter");
    };
    const selectLayer = async (id: string, name: string) => {
      if (compact) await button(page, "Open Layers").press("Enter");
      const layer = button(row(page, id), name);
      await layer.press("Enter");
      await expect(layer).toHaveAttribute("aria-current", "true");
      if (compact) await button(page.getByRole("dialog", { name: "Layers" }), "Close").press("Enter");
    };
    const device = (name: typeof viewports[number]) => button(page, name + " viewport");
    const switchDevice = async (name: typeof viewports[number]) => {
      await device(name).press("Enter");
      await expect(device(name)).toHaveAttribute("aria-pressed", "true");
    };
    const expectNoOverflow = async () => {
      await expect.poll(() => scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    };
    const styles = async () => Object.fromEntries(Object.entries((await stored(page)).document.pages[0].nodes)
      .map(([id, node]) => [id, node.styles]));
    const original = await styles();
    const nameLine = (name: string) => panel.getByText(name, { exact: true }).locator("..");
    if (inspector === "minimum") {
      await page.locator("#inspector").locator('xpath=preceding-sibling::*[@role="separator"][1]').press("End");
      await expect.poll(() => panel.evaluate((el) => el.clientWidth)).toBe(240);
    } else if (!compact) {
      await expect.poll(() => panel.evaluate((el) => el.clientWidth)).toBeGreaterThan(240);
    }

    await preview(page, first.id).locator(":scope > span").click();
    await expect(preview(page, first.id)).toHaveAttribute("aria-pressed", "true");
    await selectLayer(card.id, "Walkthrough card");
    await openInspector();
    await expect(nameLine("Walkthrough card")).toHaveText("Walkthrough card");
    await expect(panel.getByRole("group", { name: "Style scope" })).toContainText("Desktop");
    const layout = button(panel, "Layout & size");
    const spacing = button(panel, "Spacing");
    const spacingTop = (await spacing.boundingBox())!.y;
    await layout.press("Enter");
    await expect(layout).toHaveAttribute("aria-expanded", "false");
    await expect(layout).toBeFocused();
    await expect(layout).toHaveCSS("outline-width", "2px");
    expect((await spacing.boundingBox())!.y).toBeLessThan(spacingTop);
    await page.keyboard.press("Tab");
    await expect(spacing).toBeFocused();
    await expect(spacing).toBeInViewport();
    await layout.press("Enter");
    const arrangement = panel.getByRole("group", { name: "Arrangement", exact: true });
    await expect(button(arrangement, "Column")).toHaveAttribute("aria-pressed", "true");
    await button(arrangement, "Row").press("Space");
    await expect(button(arrangement, "Row")).toHaveAttribute("aria-pressed", "true");
    for (const label of ["Distribute horizontally choices", "Align vertically choices"]) {
      const center = button(panel.getByRole("group", { name: label }), "Center");
      await center.press("Enter");
      await expect(center).toHaveAttribute("aria-pressed", "true");
    }
    const gap = field(page, "Gap amount");
    await expect(gap).toHaveValue("0.75");
    await expect(preview(page, card.id)).toHaveCSS("gap", "12px");
    await expect(panel.getByRole("combobox", { name: "Gap amount unit" })).toHaveValue("rem");
    await gap.press("ControlOrMeta+A");
    await gap.pressSequentially("16px");
    await gap.press("Tab");
    const padding = field(page, "Padding all sides");
    await button(panel, "Spacing").focus();
    await padding.scrollIntoViewIfNeeded();
    await expect(padding).toBeInViewport();
    await padding.fill("24");
    await padding.press("Enter");
    await expectNoOverflow();
    await closeInspector();

    const cardPreview = preview(page, card.id);
    for (const name of viewports) {
      await switchDevice(name);
      await expect(cardPreview).toHaveCSS("flex-direction", "row");
      await expect(cardPreview).toHaveCSS("justify-content", "center");
      await expect(cardPreview).toHaveCSS("align-items", "center");
      await expect(cardPreview).toHaveCSS("gap", "16px");
      await expect(cardPreview).toHaveCSS("padding", "24px");
    }
    await preview(page, heading.id).getByText("Nested heading", { exact: true }).click();
    expect((await styles())[heading.id]).toEqual(original[heading.id]);
    await openInspector();
    await expect(nameLine(headingName)).toHaveText(headingName);
    await expect(panel.getByRole("group", { name: "Style scope" })).toContainText("Mobile");
    const size = panel.getByRole("group", { name: "Size", exact: true });
    const amount = size.getByRole("textbox", { name: "Size", exact: true });
    const mobileReset = restoreStyle(panel, "Size");
    await expect(size.getByText("From Tablet")).toBeVisible();
    await expect(amount).toHaveValue("20");
    if (compact) {
      await panel.getByRole("combobox", { name: "Weight", exact: true }).press("Tab");
      await expect(amount).toBeFocused();
    } else {
      await amount.click();
    }
    await page.keyboard.type("16");
    await amount.press("ArrowUp");
    await expect(amount).toHaveValue("17");
    await amount.press("ArrowDown");
    await expect(amount).toHaveValue("16");
    await expect(size.getByText("Changed on Mobile")).toBeVisible();
    const headingPreview = preview(page, heading.id).locator("h2");
    await expect(headingPreview).toHaveCSS("font-size", "16px");
    await expect(mobileReset).toHaveAccessibleName("Restore Tablet size · 20 px");
    await amount.press("Shift+Tab");
    await expect(mobileReset).toBeFocused();
    await expect(page.getByRole("tooltip", { name: "Restore Tablet size · 20 px" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(size).toBeFocused();
    await expect(size).toHaveCSS("outline-width", "2px");
    await expect(size.getByText("From Tablet")).toBeVisible();
    await expectNoOverflow();
    await closeInspector();
    await expect(headingPreview).toHaveCSS("font-size", "20px");
    const saved = await styles();
    expect(saved[heading.id]).toEqual({ ...original[heading.id], mobile: {} });
    expect(saved[first.id]).toEqual(original[first.id]);
    expect(saved[second.id]).toEqual(original[second.id]);
    expect(saved[card.id].base.width).toBe(original[card.id].base.width);
  });
}

for (const width of [297, 240]) {
  test(`padding identifies and edits only the selected layer at ${width}px`, async ({ page }) => {
    const { studio } = fixture([]);
    const card = createBlock("padding-card", "box");
    card.metadata = { label: "Card", appearance: "preset-card" };
    card.styles.base = { display: "flex", gap: "8px", padding: "12px" };
    const first = createBlock("padding-first", "button", { buttonLabel: "First action" });
    const second = createBlock("padding-second", "button", { buttonLabel: "Second action" });
    const longName = "SecondaryAction".repeat(6);
    second.metadata = { label: longName };
    first.styles.base.padding = "4px";
    second.styles.base.padding = "6px";
    card.childIds = [first.id, second.id];
    first.parentId = second.parentId = card.id;
    studio.rootIds = [card.id];
    studio.nodes = { [card.id]: card, [first.id]: first, [second.id]: second };
    await openEditor(page, [studio]);
    await resizeInspector(page, width);

    const panel = stylePanel(page);
    const padding = panel.getByRole("group", { name: "Inner spacing (padding)", exact: true });
    const allSides = field(padding, "Padding all sides");
    const cardFrame = preview(page, card.id);
    const firstFrame = preview(page, first.id);
    const secondFrame = preview(page, second.id);
    const scroll = panel.locator('[data-slot="scroll-area-viewport"]');
    const expectNoOverflow = async () => {
      await expect.poll(() => scroll.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    };

    await firstFrame.getByText("First action", { exact: true }).click();
    await expect(padding.getByText("Inside Button", { exact: true })).toBeVisible();
    await allSides.fill("10");
    await allSides.press("Enter");
    await expect(firstFrame.locator("[data-style-surface]")).toHaveCSS("padding", "10px");
    await expect(cardFrame).toHaveCSS("padding", "12px");
    await expectNoOverflow();

    await button(row(page, card.id), "Card").press("Enter");
    await expect(padding.getByText("Inside Card", { exact: true })).toBeVisible();
    const gap = panel.getByRole("group", { name: "Gap", exact: true });
    await expect(padding.locator("xpath=ancestor::section[1]")).toHaveAttribute("data-style-section", "Spacing");
    await expect(gap.locator("[data-gap-diagram]")).toBeVisible();
    const gapAmount = field(gap, "Gap amount");
    await gapAmount.press("ControlOrMeta+A");
    await gapAmount.pressSequentially("16px");
    await expect(cardFrame).toHaveCSS("column-gap", "16px");
    await gapAmount.press("Tab");
    await expect(gap.getByRole("combobox", { name: "Gap amount unit" })).toBeFocused();
    await page.keyboard.press("Tab");
    await button(panel, "Spacing").focus();
    await page.keyboard.press("Tab");
    await expect(restoreStyle(panel, "Inner spacing (padding)")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(padding, "Unlink padding sides")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(allSides).toBeFocused();
    await expect(allSides).toBeInViewport();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("24");
    await expect(cardFrame).toHaveCSS("padding", "24px");
    await expect(firstFrame.locator("[data-style-surface]")).toHaveCSS("padding", "10px");
    await expect(secondFrame.locator("[data-style-surface]")).toHaveCSS("padding", "6px");

    await allSides.press("Shift+Tab");
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(field(padding, "Padding top")).toBeFocused();
    await field(padding, "Padding bottom").fill("28");
    await expect(cardFrame).toHaveCSS("padding-bottom", "28px");
    await expect(cardFrame).toHaveCSS("padding-top", "24px");
    await expectNoOverflow();
    await button(padding, "Link padding sides").press("Space");
    await expect(cardFrame).toHaveCSS("padding", "24px");

    await button(row(page, second.id), longName).press("Enter");
    const longCue = padding.getByText(`Inside ${longName}`, { exact: true });
    await longCue.scrollIntoViewIfNeeded();
    await expect(longCue).toBeInViewport();
    await expectNoOverflow();
    const saved = (await stored(page)).document.pages[0].nodes;
    expect(saved[card.id].styles.base).toMatchObject({ gap: "16px", padding: "24px" });
    expect(saved[first.id].styles.base.padding).toBe("10px");
    expect(saved[second.id].styles.base.padding).toBe("6px");
  });

  test(`Gap accepts explicit units and preserves history at ${width}px`, async ({ page }) => {
    const { studio } = fixture([]);
    const card = createBlock("gap-card", "box");
    card.metadata = { label: "Gap card" };
    card.styles.base = { display: "flex", gap: "0.75rem" };
    const first = createBlock("gap-first", "button", { buttonLabel: "First" });
    const second = createBlock("gap-second", "button", { buttonLabel: "Second" });
    card.childIds = [first.id, second.id];
    first.parentId = second.parentId = card.id;
    studio.rootIds = [card.id];
    Object.assign(studio.nodes, { [card.id]: card, [first.id]: first, [second.id]: second });
    await openEditor(page, [studio]);

    const panel = page.locator("#inspector");
    await resizeInspector(page, width);

    const selectCard = () => button(row(page, card.id), "Gap card").press("Enter");
    await selectCard();
    const gap = field(page, "Gap amount");
    const unit = panel.getByRole("combobox", { name: "Gap amount unit" });
    const frame = preview(page, card.id);
    const undo = button(page, "Undo");
    const expectGap = async (amount: string, suffix: string, pixels: number) => {
      await expect(gap).toHaveValue(amount);
      await expect(unit).toHaveValue(suffix);
      await expect(frame).toHaveCSS("column-gap", `${pixels}px`);
      await expect.poll(() => frame.evaluate((element) => {
        const [a, b] = [...element.querySelectorAll(":scope > [data-node-id]")].map((child) => child.getBoundingClientRect());
        const scale = element.getBoundingClientRect().width / (element as HTMLElement).offsetWidth;
        return Math.round((b.left - a.right) / scale);
      })).toBe(pixels);
    };
    await expectGap("0.75", "rem", 12);
    await expect(undo).toBeDisabled();

    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => navigator.clipboard.writeText("16px"));
    await gap.press("ControlOrMeta+A");
    await gap.press("ControlOrMeta+V");
    await expectGap("16", "px", 16);
    await undo.press("Enter");
    await expectGap("0.75", "rem", 12);
    await expect(undo).toBeDisabled();

    await gap.press("ControlOrMeta+A");
    await gap.pressSequentially("16px");
    await expectGap("16", "px", 16);
    await gap.press("Tab");
    await expect(unit).toBeFocused();
    expect(await unit.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
    await undo.press("Enter");
    await expectGap("0.75", "rem", 12);
    await expect(undo).toBeDisabled();

    await gap.press("ControlOrMeta+A");
    await gap.pressSequentially("1.5");
    await expectGap("1.5", "rem", 24);
    await gap.fill("16pt");
    await expect(gap).toHaveAttribute("aria-invalid", "true");
    await expect(gap).toHaveAccessibleDescription(/Enter a nonnegative amount/);
    await expect(frame).toHaveCSS("column-gap", "24px");
    await gap.press("Enter");
    await expect(gap).toBeFocused();
    await gap.press("Escape");
    await expect(gap).not.toHaveAttribute("aria-invalid");
    await expectGap("1.5", "rem", 24);
    await gap.press("Enter");
    await expect(gap).not.toBeFocused();
    const scroll = stylePanel(page).locator('[data-slot="scroll-area-viewport"]');
    await expect.poll(() => scroll.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

    expect((await stored(page)).document.pages[0].nodes[card.id].styles.base.gap).toBe("1.5rem");
    await page.reload();
    await selectCard();
    await expectGap("1.5", "rem", 24);
  });
}

for (const width of [297, 240]) {
  test(`device and layer tooltips work at a ${width}px inspector width`, async ({ page }) => {
    const { studio } = fixture();
    const heading = Object.values(studio.nodes).find((node) => node.type === "heading")!;
    const headingName = "Nested heading for the layout walkthrough";
    heading.metadata = { ...heading.metadata, label: headingName };
    const otherName = "Another nested heading with a different full name";
    const other = createBlock("second-heading", "heading");
    other.metadata = { label: otherName };
    other.parentId = heading.parentId;
    studio.nodes[other.id] = other;
    studio.nodes[heading.parentId!].childIds.push(other.id);
    await openEditor(page, [studio]);
    await resizeInspector(page, width);

    const style = stylePanel(page);
    const previewHeading = preview(page, heading.id);
    await previewHeading.press("Enter");
    const activeDevice = (name: string) => style.getByRole("group", { name: "Style scope" }).getByText(name, { exact: true });
    const tooltip = (name: string) => page.getByRole("tooltip", { name, exact: true });
    const desktop = button(page, "Desktop viewport");
    const mobile = button(page, "Mobile viewport");
    for (const name of viewports) {
      await button(page, `${name} viewport`).hover();
      await expect(tooltip(name)).toBeVisible();
      await expect(desktop).toHaveAttribute("aria-pressed", "true");
    }
    await page.mouse.move(0, 0);
    await expect(tooltip("Mobile")).toBeHidden();
    const tablet = button(page, "Tablet viewport");
    await tablet.press("Shift+Tab");
    await expect(desktop).toBeFocused();
    await expect(tooltip("Desktop")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(tablet).toBeFocused();
    await expect(tooltip("Tablet")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(mobile).toBeFocused();
    await expect(tooltip("Mobile")).toBeVisible();
    await expect(mobile).toHaveAttribute("aria-pressed", "false");
    await expect(mobile).not.toHaveCSS("box-shadow", "none");
    await expect(activeDevice("Desktop")).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(tooltip("Mobile")).toBeHidden();
    await expect(mobile).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(mobile).toHaveAttribute("aria-pressed", "true");
    await expect(activeDevice("Mobile")).toBeInViewport();

    const label = style.getByText(headingName, { exact: true });
    await expect(label).toHaveAttribute("tabindex", "0");
    expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await label.hover();
    await expect(tooltip(headingName)).toBeInViewport({ ratio: 1 });
    await expect(activeDevice("Mobile")).toBeInViewport();
    await page.mouse.move(0, 0);
    await expect(tooltip(headingName)).toBeHidden();
    await style.press("Tab");
    await expect(label).toBeFocused();
    await expect(label).toHaveCSS("outline-width", "2px");
    await expect(tooltip(headingName)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip(headingName)).toBeHidden();
    await expect(label).toBeFocused();

    await button(row(page, other.id), otherName).click();
    await style.getByText(otherName, { exact: true }).hover();
    await expect(tooltip(otherName)).toBeVisible();
    await expect(tooltip(headingName)).toBeHidden();
    await expect(activeDevice("Mobile")).toBeInViewport();
    for (const area of [style, style.locator('[data-slot="scroll-area-viewport"]')]) {
      expect(await area.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    }
  });
}

test("a saved Style page preserves custom values and records one undo step per gesture", async ({ page }) => {
  const { studio } = fixture(["hero"]);
  const card = createBlock("saved-card", "box");
  card.metadata = { label: "Saved card", appearance: "preset-card" };
  const initialImage = 'url("/prototype/forma-project-1.png")';
  const changedImage = 'url("/prototype/forma-project-2.png")';
  card.styles = {
    base: {
      width: "clamp(220px, 90%, 480px)",
      margin: "-8px",
      boxShadow: "0 4px 12px rgb(0 0 0 / 30%)",
      opacity: "85%",
      backgroundImage: initialImage,
      gap: "0.5rem",
    },
    tablet: { opacity: "70%", padding: "12px 16px 20px 24px", gap: "1rem" },
    mobile: { opacity: "60%", padding: "8px 12px 16px 20px" },
  };
  studio.rootIds.unshift(card.id);
  studio.nodes[card.id] = card;
  await openEditor(page, [studio]);
  const cardPreview = preview(page, card.id);
  const panel = stylePanel(page);
  const selectCard = () => button(row(page, card.id), "Saved card").click();
  const opacity = field(page, "Opacity percentage");
  const slider = panel.getByRole("slider", { name: "Opacity slider" });
  const mobile = button(page, "Mobile viewport");

  for (const [name, value] of [["Desktop", "85"], ["Tablet", "70"], ["Mobile", "60"]] as const) {
    await button(page, name + " viewport").click();
    await preview(page, studio.rootIds[1]).press("Enter");
    await selectCard();
    await expect(opacity).toHaveValue(value);
    await expect(field(page, "Gap amount")).toHaveValue(name === "Desktop" ? "0.5" : "1");
    await expect(panel.getByRole("combobox", { name: "Gap amount unit" })).toHaveValue("rem");
  }
  expect((await stored(page)).document.pages[0].nodes).toEqual(studio.nodes);
  await expect(button(page, "Undo")).toBeDisabled();

  const readCard = async () => (await stored(page)).document.pages[0].nodes[card.id].styles;
  const verifyHistory = async (edit: () => Promise<void>, property: string, value: string) => {
    const before = await readCard();
    await edit();
    await expect(cardPreview).toHaveCSS(property, value);
    const after = await readCard();
    expect(after).not.toEqual(before);
    await button(page, "Undo").click();
    expect(await readCard()).toEqual(before);
    await button(page, "Redo").click();
    expect(await readCard()).toEqual(after);
  };
  await verifyHistory(async () => {
    await opacity.fill("4");
    await opacity.press("5");
    await opacity.press("Enter");
  }, "opacity", "0.45");
  await slider.scrollIntoViewIfNeeded();
  const track = (await slider.boundingBox())!;
  const centerY = track.y + track.height / 2;
  const beforeDrag = await readCard();
  await page.mouse.move(track.x + track.width * 0.45, centerY);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * 0.72, centerY, { steps: 10 });
  await page.mouse.up();
  const dragged = await slider.inputValue();
  expect(Number(dragged)).toBeGreaterThan(60);
  await expect(slider).toHaveAttribute("aria-valuetext", dragged + "%");
  const afterDrag = await readCard();
  await button(page, "Undo").click();
  expect(await readCard()).toEqual(beforeDrag);
  await button(page, "Redo").click();
  expect(await readCard()).toEqual(afterDrag);

  const link = button(panel, "Link padding sides");
  await expect(link).toHaveAccessibleDescription("Linking applies the top value (8 px) to all sides.");
  await verifyHistory(() => link.press("Enter"), "padding", "8px");
  const change = button(panel, "Change image");
  const image = field(page, "Background image URL");
  await change.press("Enter");
  await expect(change).toHaveAttribute("aria-expanded", "true");
  await expect(image).toBeFocused();
  await image.fill("invalid");
  await image.press("Enter");
  await expect(image).toHaveAttribute("aria-invalid", "true");
  await expect(cardPreview).toHaveCSS("background-image", /forma-project-1\.png/);
  const imageCss = changedImage.replace("/prototype/", new URL("/prototype/", page.url()).href);
  await verifyHistory(async () => {
    await image.fill("/prototype/forma-project-2.png");
    await image.press("Enter");
  }, "background-image", imageCss);
  const reset = restoreStyle(panel, "Opacity");
  await expect(reset).toHaveAccessibleName("Restore Tablet opacity · 70%");
  await verifyHistory(() => reset.press("Enter"), "opacity", "0.7");
  const saved = await readCard();
  expect(saved).toEqual({
    ...card.styles,
    mobile: { padding: "8px", backgroundImage: changedImage },
  });
  await page.reload();
  await selectCard();
  await mobile.click();
  await expect(cardPreview).toHaveCSS("padding", "8px");
  await expect(cardPreview).toHaveCSS("opacity", "0.7");
  await expect(cardPreview).toHaveCSS("background-image", imageCss);
  expect(await readCard()).toEqual(saved);
});

test("paint order, gradient stops, and Image crops change the rendered preview and survive history and reload", async ({ page }) => {
  const { studio } = fixture([]);
  const text = createBlock("painted-text", "text", { body: "Paint preview" });
  text.styles.base = { width: "240px", height: "120px", padding: "12px" };
  const image = createBlock("framed-image", "image");
  image.styles.base = { width: "240px", height: "120px" };
  studio.rootIds = [text.id, image.id];
  studio.nodes = { [text.id]: text, [image.id]: image };
  await page.route("**/paint-fixture.svg", route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><path fill="#008000" d="M0 0h240v120H0z"/><path fill="#00ff00" d="M100 0h40v120h-40z"/></svg>',
  }));
  await page.route("**/crop-fixture.svg", route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="480"><path fill="#ff0000" d="M0 0h240v240H0z"/><path fill="#0000ff" d="M0 240h240v240H0z"/></svg>',
  }));
  await page.route("**/broken-paint.txt", route => route.fulfill({ contentType: "text/plain", body: "Invalid image data" }));
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const fills = panel.locator('[data-style-section="Fills"]');
  const surface = preview(page, text.id);
  const addFill = async (name: string) => {
    await button(fills, "Add fill").click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  const source = field(fills, "Background image URL");
  const applySource = async (value: string) => {
    await source.fill(value);
    await source.press("Enter");
  };
  const rgbAt = async (target: Locator, x: number, y: number) => {
    const screenshot = await target.screenshot({ scale: "css" });
    return page.evaluate(async ({ png, x, y }) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(png), character => character.charCodeAt(0))], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return Array.from(context.getImageData(Math.floor(x * bitmap.width), Math.floor(y * bitmap.height), 1, 1).data.slice(0, 3));
    }, { png: screenshot.toString("base64"), x, y });
  };

  await surface.press("Enter");
  await expect(fills.getByText("No background fills")).toBeVisible();
  await addFill("Image");
  await applySource("/paint-fixture.svg");
  await expect(surface).toHaveCSS("background-image", /paint-fixture\.svg/);
  const choose = (name: string) => fills.getByRole("combobox", { name, exact: true });
  await choose("Size / fit").selectOption("contain");
  await choose("Position").selectOption("right bottom");
  await choose("Repeat").selectOption("repeat-x");
  await choose("Attachment").selectOption("local");
  await expect(surface).toHaveCSS("background-size", "contain");
  await expect(surface).toHaveCSS("background-position", "100% 100%");
  await expect(surface).toHaveCSS("background-repeat", "repeat-x");
  await expect(surface).toHaveCSS("background-attachment", "local");
  await choose("Size / fit").selectOption("cover");
  await choose("Position").selectOption("center");
  await choose("Repeat").selectOption("no-repeat");
  await choose("Attachment").selectOption("scroll");
  const imagePixel = await rgbAt(surface, 0.175, 0.75);
  expect(imagePixel).toEqual([0, 128, 0]);
  await addFill("Linear gradient");
  const paintCss = () => surface.evaluate(element => getComputedStyle(element).backgroundImage);
  await expect(surface).toHaveCSS("background-image", /^linear-gradient\(.*paint-fixture\.svg/);
  const beforeStop = await rgbAt(surface, 0.175, 0.75);
  expect(beforeStop).not.toEqual(imagePixel);
  await field(fills, "Stop 1 position percentage").fill("65");
  await field(fills, "Stop 1 position percentage").press("Enter");
  const afterStop = await rgbAt(surface, 0.175, 0.75);
  expect(afterStop).not.toEqual(beforeStop);
  expect(afterStop[1]).toBeGreaterThan(0);
  await field(fills, "Gradient angle in degrees").fill("90");
  await expect(surface).toHaveCSS("background-image", /90deg/);
  const blend = fills.getByRole("combobox", { name: "Background blend" });
  const beforeBlend = await rgbAt(surface, 0.175, 0.75);
  await blend.selectOption("multiply");
  await expect(surface).toHaveCSS("background-blend-mode", "multiply, normal");
  expect(await rgbAt(surface, 0.175, 0.75)).not.toEqual(beforeBlend);
  await expect(surface).toHaveCSS("opacity", "1");
  await expect(surface.locator("p")).toHaveText("Paint preview");
  await blend.selectOption("normal");
  const gradientFirst = await paintCss();
  await button(fills, "Move fill 1 down").click();
  const imageFirst = await paintCss();
  expect(imageFirst).toMatch(/^url\(.*paint-fixture\.svg.*linear-gradient/);
  expect(await rgbAt(surface, 0.175, 0.75)).toEqual(imagePixel);
  await button(page, "Undo").click();
  expect(await paintCss()).toEqual(gradientFirst);
  await button(page, "Redo").click();
  expect(await paintCss()).toEqual(imageFirst);
  const saved = (await stored(page)).document.pages[0].nodes[text.id].styles;
  await page.reload();
  await surface.press("Enter");
  await expect(button(fills, "Image fill 1")).toBeVisible();
  await expect(button(fills, "Linear gradient fill 2")).toBeVisible();
  expect(await paintCss()).toEqual(imageFirst);
  expect((await stored(page)).document.pages[0].nodes[text.id].styles).toEqual(saved);

  const frame = preview(page, image.id);
  await frame.press("Enter");
  await button(page, "Edit image").click();
  const replace = page.getByRole("dialog", { name: "Replace image" });
  await field(replace, "Image URL").fill("/crop-fixture.svg");
  await button(replace, "Apply").click();
  const img = frame.locator("img");
  await expect(img).toHaveAttribute("src", "/crop-fixture.svg");
  const size = await img.evaluate(element => [element.clientWidth, element.clientHeight]);
  expect(size).toEqual([240, 120]);
  const position = panel.getByRole("combobox", { name: "Image position", exact: true });
  await position.selectOption("center top");
  await expect(img).toHaveCSS("object-fit", "cover");
  expect(await rgbAt(img, 0.35, 0.5)).toEqual([255, 0, 0]);
  await position.selectOption("center bottom");
  await expect(img).toHaveCSS("object-position", "50% 100%");
  expect(await rgbAt(img, 0.35, 0.5)).toEqual([0, 0, 255]);
  await addFill("Image");
  await applySource("/paint-fixture.svg");
  await expect(frame).toHaveCSS("background-image", /paint-fixture\.svg/);
  await button(fills, "Change image").click();
  await applySource("url(javascript:invalid)");
  await expect(source).toHaveAttribute("aria-invalid", "true");
  await applySource("/broken-paint.txt");
  await expect(fills.getByRole("alert")).toContainText("could not be loaded as an image");
  await expect(frame).toHaveCSS("background-image", /paint-fixture\.svg/);
  await expect(img).toHaveAttribute("src", "/crop-fixture.svg");
  await expect(img).toHaveCSS("object-position", "50% 100%");
  expect(await img.evaluate(element => [element.clientWidth, element.clientHeight])).toEqual(size);
  expect(await rgbAt(img, 0.35, 0.5)).toEqual([0, 0, 255]);
  await source.press("Escape");
  await button(fills, "Remove fill 1").click();
  await expect(fills.getByText("No background fills")).toBeVisible();
  await expect(frame).toHaveCSS("background-image", "none");
  await expect(img).toHaveAttribute("src", "/crop-fixture.svg");
  await expect(img).toHaveCSS("object-position", "50% 100%");
});

for (const viewport of viewports) {
  test.describe(`${viewport} canvas`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    test("inserts a preset between sections at 60% and keeps the drag indicator mounted until Escape", async ({ page }) => {
      const { studio } = fixture(["hero", "cta"]);
      await openEditor(page, [studio]);
      await button(page, `${viewport} viewport`).click();
      for (let i = 0; i < 4; i++) await button(page, "Decrease canvas zoom").click();

      await button(page, "Sections").click();
      const source = page.getByRole("button", { name: /^Content \+ media / });
      const cta = preview(page, "cta-0");
      // Scroll both independently before starting the drag so the measured drop spans two scroll areas.
      await source.scrollIntoViewIfNeeded();
      await cta.scrollIntoViewIfNeeded();
      const oldTop = await cta.evaluate((element) => (element as HTMLElement).offsetTop);
      await dragOver(page, source, cta, 0.03);
      const indicator = page.locator("[data-insertion-indicator]");
      await expect(indicator).toHaveAttribute("data-insertion-indicator", "before");
      await page.mouse.up();

      const savedPage = (await stored(page)).document.pages[0];
      const [hero, inserted, following] = savedPage.rootIds;
      expect([hero, following]).toEqual(studio.rootIds);
      expect(savedPage.nodes[inserted].metadata?.preset).toBe("content-media");
      const previewOrder = await page.locator("article [data-node-id]").evaluateAll((elements) =>
        elements.filter((element) => !element.parentElement?.closest("[data-node-id]")).map((element) => element.getAttribute("data-node-id")));
      const layersOrder = await page.locator("[data-layer-node-id]").evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-layer-node-id")));
      expect(previewOrder).toEqual(savedPage.rootIds);
      expect(layersOrder.filter((id) => id && savedPage.rootIds.includes(id))).toEqual(savedPage.rootIds);
      expect(await cta.evaluate((element) => (element as HTMLElement).offsetTop)).toBeGreaterThan(oldTop);

      await button(page, "Blocks").click();
      const text = button(page, "Text");
      const eyebrow = preview(page, inserted).getByText("Our approach", { exact: true });
      const heading = preview(page, inserted).getByRole("heading");
      await text.scrollIntoViewIfNeeded();
      await eyebrow.scrollIntoViewIfNeeded();
      const headingBox = (await heading.boundingBox())!;
      await dragOver(page, text, eyebrow);
      await expect(indicator).toBeVisible();
      const element = (await indicator.elementHandle())!;
      await page.mouse.move(headingBox.x + headingBox.width / 2, headingBox.y + headingBox.height / 2, { steps: 5 });
      await expect(indicator).toBeVisible();
      expect(await element.evaluate((indicator) => indicator.isConnected)).toBe(true);
      const url = page.url();
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await expect(indicator).toHaveCount(0);
      expect((await stored(page)).document.pages[0]).toEqual(savedPage);
      await expect(page).toHaveURL(url);
    });

    test("syncs Layers, reparents the selected heading, and preserves hidden descendants", async ({ page }) => {
      const { studio } = fixture();
      const find = (preset: string, label: string) => Object.values(studio.nodes)
        .find((node) => node.id.startsWith(preset) && node.metadata?.label === label)!;
      const content = find("content-media", "Content");
      const eyebrow = find("content-media", "Eyebrow");
      const heading = find("content-media", "Heading");
      const description = find("content-media", "Description");
      const heroContainer = studio.nodes[find("hero", "Heading").parentId!];
      await openEditor(page, [studio]);
      await button(page, `${viewport} viewport`).click();

      await button(row(page, content.id), "Collapse Content").click();
      await expect(row(page, eyebrow.id)).toHaveCount(0);
      await preview(page, eyebrow.id).click();
      await expect(button(row(page, eyebrow.id), "Eyebrow")).toHaveAttribute("aria-current", "true");
      await expect(page.locator("main > footer")).toContainText("Studio › Content + media › Content › Eyebrow");
      await preview(page, eyebrow.id).getByText("Our approach").dblclick();
      await expect(field(page, "Eyebrow")).toBeFocused();
      await field(page, "Eyebrow").fill("Our design process");
      await field(page, "Eyebrow").press("Control+Enter");
      await expect(preview(page, eyebrow.id)).toBeFocused();
      await expect(savedStatus(page)).toBeVisible();
      await page.reload();
      await button(page, `${viewport} viewport`).click();
      await expect(preview(page, eyebrow.id)).toHaveText("Our design process");
      await preview(page, eyebrow.id).press("Enter");
      await page.keyboard.press("Tab");
      await expect(preview(page, eyebrow.id).getByText("Our design process")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(field(page, "Eyebrow")).toBeFocused();
      await field(page, "Eyebrow").fill("Discard this draft");
      await field(page, "Eyebrow").press("Escape");
      await expect(preview(page, eyebrow.id)).toHaveText("Our design process");

      const headingButton = button(row(page, heading.id), "Heading");
      await headingButton.press("Enter");
      await expect(preview(page, heading.id)).toHaveAttribute("aria-pressed", "true");
      const beforeMove = (await stored(page)).document.pages[0];
      const destination = row(page, heroContainer.id);
      await button(destination, "Collapse Content").click();
      await dragOver(page, row(page, heading.id), destination);
      await expect(destination).toHaveClass(/ring-orange-500/);
      await expect(button(destination, "Collapse Content")).toBeVisible();
      await page.mouse.up();
      await expect(preview(page, heroContainer.id).locator(`:scope > [data-node-id="${heading.id}"]`)).toBeVisible();
      await expect(headingButton).toHaveAttribute("aria-current", "true");
      const moved = (await stored(page)).document.pages[0];
      expect(moved.nodes[heading.id].parentId).toBe(heroContainer.id);
      expect(moved.nodes[heroContainer.id].childIds).toEqual([...heroContainer.childIds, heading.id]);
      expect(moved.nodes[content.id].childIds).toEqual(content.childIds.filter((id) => id !== heading.id));
      await button(page, "Undo").click();
      expect((await stored(page)).document.pages[0]).toEqual(beforeMove);
      await button(page, "Redo").click();
      expect((await stored(page)).document.pages[0]).toEqual(moved);
      await button(page, "Undo").click();

      await button(row(page, description.id), "Hide Description").click();
      await button(row(page, content.id), "Hide Content").click();
      await expect(preview(page, heading.id)).toHaveCount(0);
      await expect(preview(page, description.id)).toHaveCount(0);
      await expect(headingButton).toHaveAttribute("aria-description", "Hidden by a parent layer");
      await expect(button(row(page, description.id), "Description")).toHaveAttribute("aria-description", "Hidden by a parent layer");
      await headingButton.press("Space");
      await expect(headingButton).toHaveAttribute("aria-current", "true");
      await expect(button(row(page, heading.id), "Hide Heading")).toBeVisible();
      await button(row(page, content.id), "Show Content").click();
      await expect(preview(page, heading.id)).toBeVisible();
      await expect(preview(page, description.id)).toHaveCount(0);
      await button(row(page, description.id), "Show Description").click();
      await expect(preview(page, description.id)).toBeVisible();

      await button(row(page, eyebrow.id), "Eyebrow").click();
      await expect(button(stylePanel(page), "Typography")).toBeVisible();
      await expect(button(page, "Layout & size")).toBeVisible();
      await expect(button(page, "Appearance")).toBeVisible();
      await button(row(page, "content-media-0"), "Content + media").click();
      await expect(button(page, "Layout & size")).toBeVisible();
      await expect(button(page, "Appearance")).toBeVisible();
      await expect(button(stylePanel(page), "Typography")).toHaveCount(0);
    });
  });
}

test("tablet Grid tracks and gap reflow real children, inherit, reset, and persist", async ({ page }) => {
  const { studio, second } = fixture(["gallery"]);
  const grid = Object.values(studio.nodes).find((node) => node.type === "grid")!;
  await openEditor(page, [studio, second]);
  await row(page, grid.id).getByRole("button", { name: "Image grid", exact: true }).click();
  const frame = preview(page, grid.id);
  const first = preview(page, grid.childIds[0]);
  const secondImage = preview(page, grid.childIds[1]);
  const columns = field(page, "Grid columns");
  const gap = field(page, "Gap");
  await openAdvanced(page, "Layout & size");
  const base = await columns.inputValue();
  await button(page, "Tablet viewport").click();
  await openAdvanced(page, "Layout & size");
  await columns.fill("minmax(0, 1fr)");
  await expect.poll(async () => (await secondImage.boundingBox())!.y - (await first.boundingBox())!.y).toBeGreaterThan(0);
  await columns.fill("minmax(0, 1fr) minmax(0, 1fr)");
  await gap.fill("24px");
  await expect(frame).toHaveCSS("gap", "24px");
  await expect.poll(async () => (await secondImage.boundingBox())!.y - (await first.boundingBox())!.y).toBe(0);
  await button(page, "Mobile viewport").click();
  await openAdvanced(page, "Layout & size");
  await expect(gap).toHaveValue("24px");
  await button(page, "Desktop viewport").click();
  await openAdvanced(page, "Layout & size");
  await expect(columns).toHaveValue(base);
  await expect(frame).toHaveCSS("gap", "16px");
  await stored(page);
  await page.reload();
  await button(row(page, grid.id), "Image grid").click();
  await button(page, "Tablet viewport").click();
  await openAdvanced(page, "Layout & size");
  await expect(gap).toHaveValue("24px");
  await restoreStyle(page, "Gap").click();
  await expect(frame).toHaveCSS("gap", "16px");
  await button(page, "About").click();
  await button(page, "Undo").click();
  await expect(page.getByText("About · Tablet")).toBeVisible();
  expect((await stored(page)).selectedPageId).toBe(second.id);
  await button(page, "Studio").click();
  await expect(frame).toHaveCSS("gap", "24px");
  await button(page, "Redo").click();
  await expect(frame).toHaveCSS("gap", "16px");
});

test("invalid Layers drops are inert and a scrolled canvas accepts empty-container drops", async ({ page }) => {
  const { studio } = fixture(["hero", "content-media"], 24);
  const grid = createBlock("empty-grid", "grid");
  studio.rootIds.push(grid.id);
  studio.nodes[grid.id] = grid;
  const content = Object.values(studio.nodes).find((node) => node.metadata?.appearance === "split-content" && node.id.startsWith("content-media"))!;
  const headingId = content.childIds.find((id) => studio.nodes[id].type === "heading")!;
  await openEditor(page, [studio]);

  await button(row(page, "hero-0"), "Collapse Hero").click();
  const contentRow = row(page, content.id);
  await dragOver(page, contentRow, row(page, headingId));
  await expect(page.getByRole("status").filter({ hasText: "The destination is not a container" })).toBeVisible();
  await page.mouse.up();
  expect((await stored(page)).document.pages[0]).toEqual(studio);
  await expect(button(page, "Undo")).toBeDisabled();

  await button(page, "Mobile viewport").click();
  const empty = preview(page, grid.id);
  await empty.scrollIntoViewIfNeeded();
  await expect(empty).toHaveCSS("outline-style", "dashed");
  await empty.click();
  await expect(button(row(page, grid.id), "Grid")).toHaveAttribute("aria-current", "true");
  const layerViewport = row(page, grid.id).locator('xpath=ancestor::div[@data-slot="scroll-area-viewport"]');
  expect(await layerViewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const quick = page.getByText("Quick insert", { exact: true }).locator("..");
  const quickViewport = quick.locator('xpath=ancestor::div[@data-slot="scroll-area-viewport"]');
  await quickViewport.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(quick).toHaveCSS("position", "sticky");
  await expect(quick).not.toHaveCSS("box-shadow", "none");
  await dragOver(page, page.locator("[data-canvas-move-handle]"), empty);
  await expect(page.getByRole("status").filter({ hasText: "A node cannot be moved into itself or its descendant" })).toBeVisible();
  await page.mouse.up();
  expect((await stored(page)).document.pages[0]).toEqual(studio);

  const source = page.locator('button[draggable="true"]').filter({ hasText: /^Text$/ });
  await dragOver(page, source, empty);
  await expect(page.locator("[data-insertion-indicator]")).toHaveAttribute("data-insertion-indicator", "inside");
  await page.mouse.up();
  const [{ id: insertedId, parentId }] = Object.values((await stored(page)).document.pages[0].nodes)
    .filter((node) => node.parentId === grid.id);
  expect(parentId).toBe(grid.id);
  await expect(empty.locator(`[data-node-id="${insertedId}"]`)).toHaveAttribute("aria-pressed", "true");
  await button(page, "Undo").click();
  await expect(empty.locator("[data-node-id]")).toHaveCount(0);
  await expect(empty).toHaveCSS("outline-style", "dashed");
});

for (const device of [{ name: "Tablet", width: 820, height: 1024 }, { name: "Mobile", width: 390, height: 844 }]) {
  test.describe(`${device.name} touch shell`, () => {
    test.use({ hasTouch: true, viewport: { width: device.width, height: device.height } });

    test("exposes inserts, moves, inspector edits, page switching and undo", async ({ page }) => {
      const { studio, second } = fixture(["hero", "cta"]);
      await openEditor(page, [studio, second]);
      await button(page, `${device.name} viewport`).tap();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(device.width);
      const layersTrigger = button(page, "Open Layers");
      await layersTrigger.press("Enter");
      const layers = page.getByRole("dialog", { name: "Layers" });
      await button(row(page, "hero-0"), "Hero").press("Space");
      await expect(button(row(page, "hero-0"), "Hero")).toHaveAttribute("aria-current", "true");
      await button(layers, "Close").tap();
      await expect(layersTrigger).toBeFocused();

      const quickTrigger = button(page, "Open Quick insert");
      await quickTrigger.tap();
      const quick = page.getByRole("dialog", { name: "Quick insert" });
      await button(quick, "Sections").tap();
      await quick.getByRole("searchbox").fill("split text");
      await quick.getByRole("button", { name: /^Content \+ media / }).press("Enter");
      await button(quick, "Close").tap();
      const inserted = (await stored(page)).document.pages[0].rootIds[1];
      await expect(preview(page, inserted)).toHaveAttribute("aria-label", "Content + media");

      const inspectorTrigger = button(page, "Open Inspector");
      await inspectorTrigger.tap();
      const inspector = page.getByRole("dialog", { name: "Inspector" });
      await expect(button(inspector, "Layout & size")).toBeVisible();
      await expect(button(inspector, "Appearance")).toBeVisible();
      await expect(inspector.getByRole("tab", { name: "Settings" })).toBeDisabled();
      await field(page, "Gap amount").fill("24px");
      await button(inspector, "Close").tap();
      await expect(preview(page, inserted)).toHaveCSS("gap", "24px");
      await expect(inspectorTrigger).toBeFocused();

      const savedPage = (await stored(page)).document.pages[0];
      await layersTrigger.tap();
      const container = savedPage.nodes[savedPage.nodes[inserted].childIds[0]];
      const heading = container.childIds.find((id) => savedPage.nodes[id].type === "heading")!;
      const moveTrigger = button(row(page, heading), "Move Heading");
      await moveTrigger.press("Enter");
      const moveDialog = page.getByRole("dialog", { name: "Move Heading" });
      await moveDialog.getByRole("combobox", { name: "Destination layer" }).selectOption("cta-0");
      await moveDialog.getByRole("combobox", { name: "Position" }).selectOption("inside");
      await button(moveDialog, "Move layer").tap();
      await expect(moveTrigger).toBeFocused();
      await button(layers, "Close").tap();
      await expect(preview(page, "cta-0").locator(`[data-node-id="${heading}"]`)).toBeVisible();

      await button(page, "Switch page").tap();
      await page.getByRole("menuitem", { name: "About", exact: true }).tap();
      await button(page, "Undo").tap();
      expect((await stored(page)).selectedPageId).toBe("about");
      await button(page, "Switch page").tap();
      await page.getByRole("menuitem", { name: "Studio", exact: true }).tap();
      await expect(preview(page, container.id).locator(`[data-node-id="${heading}"]`)).toBeVisible();
      await button(page, "Redo").tap();
      await expect(preview(page, "cta-0").locator(`[data-node-id="${heading}"]`)).toBeVisible();
      await stored(page);
      await page.reload();
      await expect(savedStatus(page)).toBeVisible();
      const viewport = button(page, `${device.name} viewport`);
      await viewport.tap();
      await expect(viewport).toHaveAttribute("aria-pressed", "true");
      await expect(preview(page, inserted)).toHaveCSS("gap", "24px");
      await expect(preview(page, "cta-0").locator(`[data-node-id="${heading}"]`)).toBeVisible();
    });
  });
}

test("autosave reports full browser storage and keeps the current edit available", async ({ page }) => {
  const { studio } = fixture(["content-media"]);
  const eyebrow = Object.values(studio.nodes).find((node) => node.metadata?.label === "Eyebrow")!;
  await openEditor(page, [studio]);
  await page.evaluate((editorKey) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === editorKey) throw new DOMException("Storage full", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  }, editorStorageKey);
  await preview(page, eyebrow.id).getByText("Our approach").dblclick();
  await field(page, "Eyebrow").fill("Visible unsaved change");
  await field(page, "Eyebrow").press("Control+Enter");
  await expect(page.getByRole("status").filter({ hasText: "Could not save changes to browser storage." })).toBeVisible();
  await expect(preview(page, eyebrow.id)).toHaveText("Visible unsaved change");
  await page.reload();
  await expect(preview(page, eyebrow.id)).toHaveText("Our approach");
});

test("subtree deletion confirms its scope, restores focus, and uses one history step", async ({ page }) => {
  const { studio } = fixture();
  await openEditor(page, [studio]);
  const trigger = button(row(page, "hero-0"), "Delete Hero");
  const dialog = page.getByRole("dialog", { name: "Delete layer?" });
  await trigger.press("Enter");
  await expect(dialog).toContainText("Hero and all its descendants");
  await expect(button(dialog, "Cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await button(dialog, "Delete layer").press("Enter");
  const next = button(row(page, "content-media-0"), "Content + media");
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("aria-current", "true");
  await expect(preview(page, "hero-0")).toHaveCount(0);
  await button(page, "Undo").click();
  expect((await stored(page)).document.pages[0]).toEqual(studio);
  await expect(button(page, "Undo")).toBeDisabled();
});

test("deep Layers rows keep aligned actions and readable names in a narrow panel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { studio } = fixture([], 40);
  const labelAt = (depth: number) => `Layer ${depth} with a deliberately long descriptive name`;
  for (let depth = 0; depth <= 10; depth++) {
    const node = createBlock(`depth-${depth}`, depth === 10 ? "heading" : "box");
    node.metadata = { label: labelAt(depth) };
    node.visible = depth !== 3;
    if (depth === 0) studio.rootIds.unshift(node.id);
    else {
      node.parentId = `depth-${depth - 1}`;
      studio.nodes[node.parentId].childIds.push(node.id);
    }
    studio.nodes[node.id] = node;
  }
  await openEditor(page, [studio]);
  const root = row(page, "depth-0");
  const viewport = root.locator('xpath=ancestor::div[@data-slot="scroll-area-viewport"]');
  const handle = page.locator('[data-slot="resizable-handle"][aria-orientation="vertical"]').first();

  async function resizePanel(distance: number) {
    const bounds = (await handle.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 6 });
    await page.mouse.up();
  }

  async function checkRows() {
    for (const depth of [0, 3, 6, 10]) {
      const layer = row(page, `depth-${depth}`);
      const select = button(layer, labelAt(depth));
      await expect(layer.locator("..")).toHaveAttribute("aria-level", String(depth + 1));
      const rootBounds = (await root.boundingBox())!;
      const bounds = (await layer.boundingBox())!;
      expect([bounds.x, bounds.width]).toEqual([rootBounds.x, rootBounds.width]);
      const actions = layer.getByRole("button", { name: /^(Move|Hide|Show|Delete) / });
      const actionBounds = await actions.evaluateAll((controls) =>
        controls.map((control) => {
          const { left, width } = control.getBoundingClientRect();
          return [left, width];
        }));
      const rootActionBounds = await root.getByRole("button", { name: /^(Move|Hide|Delete) / })
        .evaluateAll((controls) => controls.map((control) => {
          const { left, width } = control.getBoundingClientRect();
          return [left, width];
        }));
      expect(actionBounds).toEqual(rootActionBounds);
      expect(actionBounds).toHaveLength(3);
      for (const [left, width] of actionBounds) {
        expect(width).toBeGreaterThanOrEqual(24);
        expect(left + width).toBeLessThanOrEqual(bounds.x + bounds.width);
      }
      const text = select.locator("span");
      const labelBounds = await text.evaluate((element) => ({
        width: element.clientWidth,
        contentWidth: element.scrollWidth,
        overflow: getComputedStyle(element).textOverflow,
      }));
      expect(labelBounds.width, `label width at depth ${depth}`).toBeGreaterThan(0);
      expect(labelBounds.contentWidth, `label content width at depth ${depth}`).toBeGreaterThan(labelBounds.width);
      expect(labelBounds.overflow).toBe("ellipsis");
      expect(await text.evaluate((element) => getComputedStyle(element).textDecorationLine))
        .toBe(depth === 0 ? "none" : "line-through");
    }
    expect(await viewport.evaluate((element) => [
      element.scrollWidth === element.clientWidth,
      element.scrollHeight > element.clientHeight,
    ])).toEqual([true, true]);
  }

  await resizePanel(-100);
  expect(Math.round((await viewport.boundingBox())!.width)).toBe(200);
  await checkRows();

  const deep = row(page, "depth-10");
  const select = button(deep, labelAt(10));
  const move = button(deep, `Move ${labelAt(10)}`);
  const eye = button(deep, `Hide ${labelAt(10)}`);
  const remove = button(deep, `Delete ${labelAt(10)}`);
  await select.press("Enter");
  await expect(select).toHaveAttribute("aria-current", "true");
  await expect(select).toHaveAccessibleDescription(/Hidden by a parent layer/);
  await expect(deep).toHaveClass(/bg-orange-100/);
  await expect(remove).toHaveCSS("opacity", "1");
  await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const heading = page.getByRole("heading", { name: "Layers", exact: true }).locator("..");
  expect((await heading.boundingBox())!.y).toBe((await viewport.boundingBox())!.y);
  await expect(heading).not.toHaveCSS("box-shadow", "none");

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(select).toBeFocused();
  const nameTooltip = page.getByRole("tooltip").filter({ hasText: labelAt(10) });
  await expect(nameTooltip).toContainText(`Studio › ${labelAt(0)}`);
  await expect(nameTooltip).toContainText(labelAt(9));
  await page.keyboard.press("Escape");
  await expect(nameTooltip).toBeHidden();
  await heading.hover();
  await select.hover();
  await expect(nameTooltip).toBeVisible();
  await page.keyboard.press("Escape");

  const scrollTop = await viewport.evaluate((element) => element.scrollTop);
  const expandedRows = () => viewport.locator('button[aria-expanded="true"]').evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label")));
  const expandedBeforeResize = await expandedRows();
  await resizePanel(24);
  expect(Math.round((await viewport.boundingBox())!.width)).toBe(224);
  expect(await viewport.evaluate((element) => element.scrollTop)).toBe(scrollTop);
  await expect(select).toHaveAttribute("aria-current", "true");
  await expect(button(root, `Collapse ${labelAt(0)}`)).toHaveAttribute("aria-expanded", "true");
  await checkRows();

  expect(await expandedRows()).toEqual(expandedBeforeResize);
  expect((await stored(page)).document.pages[0]).toEqual(studio);
  await move.click();
  await expect(page.getByRole("dialog", { name: `Move ${labelAt(10)}` })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(move).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(eye).toBeFocused();
  await page.keyboard.press("Space");
  await expect(button(deep, `Show ${labelAt(10)}`)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Delete layer?" })).toBeVisible();
  await button(page, "Cancel").click();
  expect((await stored(page)).document.pages[0].nodes["depth-10"].visible).toBe(false);

  const destination = row(page, "depth-6");
  // Keep both rows within the viewport and clear of the sticky heading and drag-scroll edges.
  await destination.evaluate((element) => {
    const viewport = element.closest('[data-slot="scroll-area-viewport"]')!;
    viewport.scrollTop += element.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 72;
  });
  await dragOver(page, deep, destination);
  await expect(destination).toHaveClass(/ring-orange-500/);
  await page.mouse.up();
  expect((await stored(page)).document.pages[0].nodes["depth-10"].parentId).toBe("depth-6");
  await expect(select).toHaveAttribute("aria-current", "true");
  await button(page, "Undo").click();
  expect((await stored(page)).document.pages[0].nodes["depth-10"].parentId).toBe("depth-9");

  await page.setViewportSize({ width: 320, height: 700 });
  await button(page, "Open Layers").press("Enter");
  const compact = page.getByRole("dialog", { name: "Layers" });
  const compactName = button(compact, labelAt(0));
  await compactName.hover();
  const compactTooltip = page.getByRole("tooltip").filter({ hasText: labelAt(0) });
  await expect(compactTooltip).toBeVisible();
  await expect.poll(() => compactTooltip.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
});

test("a Layers drag scrolls a long tree and applies the indicated sibling position", async ({ page }) => {
  const { studio } = fixture([], 40);
  await openEditor(page, [studio]);
  const first = row(page, "extra-0");
  const panel = first.locator('xpath=ancestor::div[@data-slot="scroll-area-viewport"]');
  const bounds = (await panel.boundingBox())!;
  const source = (await first.boundingBox())!;
  const x = source.x + source.width / 2;
  await page.mouse.move(x, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, bounds.y + bounds.height - 6, { steps: 10 });
  await page.mouse.move(x + 1, bounds.y + bounds.height - 6);
  await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(300);
  // Leave the panel to stop auto-scroll, then choose a row away from the sticky heading and edges.
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + bounds.width + 20, y);
  const targetId = await panel.evaluate((element, middle) => {
    return Array.from(element.querySelectorAll<HTMLElement>("[data-layer-node-id]")).find((row) => {
      const { top, height } = row.getBoundingClientRect();
      return top + height / 2 >= middle;
    })?.dataset.layerNodeId;
  }, y);
  expect(targetId).toBeDefined();
  const target = row(page, targetId!);
  const targetBounds = (await target.boundingBox())!;
  const afterY = targetBounds.y + targetBounds.height * 0.85;
  await page.mouse.move(x, afterY);
  await page.mouse.move(x + 1, afterY);
  await expect(target.locator("..").locator(":scope > .-bottom-px")).toBeVisible();
  await page.mouse.up();
  const expected = studio.rootIds.slice(1);
  expected.splice(expected.indexOf(targetId!) + 1, 0, "extra-0");
  expect((await stored(page)).document.pages[0].rootIds).toEqual(expected);
  await button(page, "Undo").click();
  expect((await stored(page)).document.pages[0].rootIds).toEqual(studio.rootIds);

  const beforeTarget = row(page, "extra-2");
  await dragOver(page, row(page, "extra-4"), beforeTarget, 0.15);
  await expect(beforeTarget.locator("..").locator(":scope > .-top-px")).toBeVisible();
  await page.mouse.up();
  expect((await stored(page)).document.pages[0].rootIds.slice(0, 5)).toEqual(["extra-0", "extra-1", "extra-4", "extra-2", "extra-3"]);
});

test("Effects preserve shadow and filter stack order through edits, undo and reload", async ({ page }) => {
  const { studio } = fixture([], 1);
  const id = studio.rootIds[0];
  const node = studio.nodes[id];
  node.metadata = { label: "Effect heading" };
  node.styles.base.boxShadow = "inset -2px 0 4px rgb(255, 0, 0)";
  await openEditor(page, [studio]);
  const surface = preview(page, id);
  const select = () => button(row(page, id), "Effect heading").click();
  const add = async (name: string) => {
    await button(page, "Add effect").click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  await select();
  await add("Shadow");
  await field(stylePanel(page).getByRole("group", { name: "Shadow 2", exact: true }), "Offset X").fill("15");
  await expect(surface).toHaveCSS("box-shadow", /rgb\(255, 0, 0\) -2px 0px 4px 0px inset, .*15px 12px 28px -8px/);
  const ordered = (await stored(page)).document.pages[0].nodes[id].styles.base.boxShadow;
  expect(ordered).toEqual(["inset -2px 0 4px rgb(255, 0, 0)", expect.stringMatching(/^15px 12px 28px -8px /)]);

  await add("Filter");
  await add("Filter");
  const second = stylePanel(page).getByRole("group", { name: "Filter 2", exact: true });
  await second.getByLabel("Filter type").selectOption("saturate");
  await second.getByLabel("Amount").fill("140%");
  await expect(surface).toHaveCSS("filter", "blur(12px) saturate(1.4)");
  await button(page, "Move filter 2 up").click();
  await expect(surface).toHaveCSS("filter", "saturate(1.4) blur(12px)");

  await button(page, "Remove shadow 1").click();
  await expect(surface).not.toHaveCSS("box-shadow", /inset/);
  await button(page, "Undo").click();
  await expect(surface).toHaveCSS("box-shadow", /inset, .*15px 12px 28px -8px/);
  expect((await stored(page)).document.pages[0].nodes[id].styles.base.boxShadow).toEqual(ordered);
  await page.reload();
  await select();
  await expect(surface).toHaveAttribute("aria-pressed", "true");
  await expect(surface).toHaveCSS("box-shadow", /inset, .*15px 12px 28px -8px/);
  await expect(surface).toHaveCSS("filter", "saturate(1.4) blur(12px)");
});

test("Transform order, pivot, and shared compact controls survive history and reload", async ({ page }) => {
  const { studio } = fixture([]);
  const target = createBlock("transform-target", "heading", { title: "Asymmetric block" });
  target.metadata = { label: "Asymmetric block" };
  target.styles.base = { width: "320px", height: "130px", backgroundColor: "#fcd9bf" };
  const sibling = createBlock("transform-sibling", "heading", { title: "Sibling" });
  sibling.metadata = { label: "Sibling" };
  sibling.styles.base = { width: "180px", height: "120px" };
  studio.rootIds = [target.id, sibling.id];
  studio.nodes = { [target.id]: target, [sibling.id]: sibling };
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const frame = preview(page, target.id);
  const untouched = preview(page, sibling.id);
  const siblingBefore = await untouched.boundingBox();
  const expanded = panel.locator("[data-expanded-controls] > summary");
  const inlineTransform = () => frame.evaluate(element => (element as HTMLElement).style.transform);
  const savedTransform = async () => (await stored(page)).document.pages[0].nodes[target.id].styles.base.transform;
  await button(row(page, target.id), "Asymmetric block").click();
  await field(panel, "Translate X").fill("80");
  await field(panel, "Rotate").fill("30");
  const original = ["translate(80px, 0px)", "rotateZ(30deg)"];
  const reversed = original.toReversed();
  expect(await savedTransform()).toEqual(original);
  const translateFirst = (await frame.boundingBox())!;
  await expanded.click();
  await expect(field(panel, "Translate X")).toHaveValue("80px");
  await expect(field(panel, "Rotate Z")).toHaveValue("30deg");
  await button(panel, "Move transform 2 up").press("Enter");
  expect(await savedTransform()).toEqual(reversed);
  const rotateFirst = (await frame.boundingBox())!;
  expect(Math.abs(rotateFirst.y - translateFirst.y)).toBeGreaterThan(20);
  await button(page, "Undo").click();
  expect(await savedTransform()).toEqual(original);
  expect(await frame.boundingBox()).toEqual(translateFirst);
  await button(page, "Redo").click();
  expect(await savedTransform()).toEqual(reversed);
  expect(await frame.boundingBox()).toEqual(rotateFirst);

  await panel.getByRole("combobox", { name: "Origin", exact: true }).selectOption("left top");
  await expect(frame).toHaveCSS("transform-origin", "0px 0px");
  const cornerPivot = (await frame.boundingBox())!;
  expect(Math.hypot(cornerPivot.x - rotateFirst.x, cornerPivot.y - rotateFirst.y)).toBeGreaterThan(20);
  await button(panel, "Add transform").click();
  await page.getByRole("menuitem", { name: "Scale X / Y", exact: true }).click();
  await field(panel, "Scale X").fill("1.25");
  await expanded.click();
  await expect(field(panel, "Scale")).toHaveValue("Mixed");
  await field(panel, "Scale").fill("110%");
  const final = [...reversed, "scale(1.1, 1.1)"];
  expect(await savedTransform()).toEqual(final);
  expect(await untouched.boundingBox()).toEqual(siblingBefore);
  await expect(untouched).toHaveCSS("transform", "none");
  await button(row(page, sibling.id), "Sibling").click();
  const hit = await frame.evaluate(element => {
    const rect = element.getBoundingClientRect();
    for (const y of [0.25, 0.5, 0.75].map(fraction => rect.top + fraction * rect.height)) {
      for (const x of [0.25, 0.5, 0.75].map(fraction => rect.left + fraction * rect.width)) {
        if (element.contains(document.elementFromPoint(x, y))) return { x, y };
      }
    }
    throw new Error("The transformed block has no reachable canvas hit target.");
  });
  await page.mouse.click(hit.x, hit.y);
  await expect(frame).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await button(row(page, target.id), "Asymmetric block").click();
  expect(await savedTransform()).toEqual(final);
  expect(await inlineTransform()).toBe(final.join(" "));
  await expect(frame).toHaveCSS("transform-origin", "0px 0px");
});

test("Transform depth projects a rotated child surface and backface controls its hit target", async ({ page }) => {
  const { studio } = fixture([]);
  const parent = createBlock("depth-parent", "grid");
  const child = createBlock("depth-child", "button", { buttonLabel: "Rotated child" });
  parent.metadata = { label: "Depth parent" };
  parent.styles.base = { display: "block", width: "440px", height: "240px", padding: "60px", backgroundColor: "#e0e7ff" };
  child.metadata = { label: "Rotated child" };
  child.styles.base = { width: "150px", height: "64px", backgroundColor: "#923c21" };
  child.parentId = parent.id;
  parent.childIds = [child.id];
  studio.rootIds = [parent.id];
  studio.nodes = { [parent.id]: parent, [child.id]: child };
  await openEditor(page, [studio]);
  const panel = stylePanel(page);
  const frame = preview(page, child.id);
  const surface = frame.locator("[data-style-surface]");
  const parentFrame = preview(page, parent.id);
  const expanded = panel.locator("[data-expanded-controls] > summary");
  const chooseChild = () => button(row(page, child.id), "Rotated child").click();
  const chooseParent = () => button(row(page, parent.id), "Depth parent").click();
  const add = async (name: string, label: string, value: string) => {
    await button(panel, "Add transform").click();
    await page.getByRole("menuitem", { name, exact: true }).click();
    await field(panel, label).fill(value);
  };
  const select = (name: string) => panel.getByRole("combobox", { name, exact: true });
  const hitChild = () => surface.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return !!document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('[data-node-id="depth-child"] [data-style-surface]');
  });
  await chooseChild();
  await expanded.click();
  await expect(select("3D children")).toHaveCount(0);
  await expect(field(panel, "Perspective")).toHaveCount(0);
  await add("Translate Z", "Translate Z", "70");
  await add("Rotate Y", "Rotate Y", "145");
  await expect(frame).toHaveCSS("transform", "none");
  await expect(surface).toHaveCSS("transform", /^matrix3d/);
  const unprojected = (await surface.boundingBox())!;

  await chooseParent();
  await field(panel, "Perspective").fill("420");
  await expect(parentFrame).toHaveCSS("perspective", "420px");
  await expanded.click();
  await select("3D children").selectOption("preserve-3d");
  await expect(parentFrame).toHaveCSS("transform-style", "preserve-3d");
  await expect(frame).toHaveCSS("transform-style", "preserve-3d");
  const projected = (await surface.boundingBox())!;
  expect(Math.abs(projected.width - unprojected.width)).toBeGreaterThan(5);
  await add("Rotate X", "Rotate X", "24deg");
  const preserved = (await surface.boundingBox())!;
  await select("3D children").selectOption("flat");
  const flattened = (await surface.boundingBox())!;
  expect(Math.hypot(preserved.y - flattened.y, preserved.height - flattened.height)).toBeGreaterThan(2);
  await select("3D children").selectOption("preserve-3d");
  await expect.poll(hitChild).toBe(true);
  await surface.click();
  await expect(frame).toHaveAttribute("aria-pressed", "true");
  await expanded.click();
  await select("Backface").selectOption("hidden");
  await expect(surface).toHaveCSS("backface-visibility", "hidden");
  await expect.poll(hitChild).toBe(false);
  await chooseParent();
  await chooseChild();
  await expect(frame).toHaveAttribute("aria-pressed", "true");
});

test("Transform controls preserve legacy CSS and leave repeated entries individually editable", async ({ page }) => {
  const { studio } = fixture([], 1);
  const id = studio.rootIds[0];
  studio.nodes[id].metadata = { label: "Legacy transform" };
  const css = "rotate(10deg) translateY(calc(10% + 2px)) rotateZ(20deg) skew(-4deg, 7deg)";
  studio.nodes[id].styles.base.transform = css;
  await openEditor(page, [studio]);
  await button(row(page, id), "Legacy transform").click();
  const panel = stylePanel(page);
  const compact = panel.locator("[data-compact-controls]");
  await expect(compact.getByText("Mixed", { exact: true })).toBeVisible();
  await expect(field(compact, "Translate Y")).toHaveValue("calc(10% + 2px)");
  await expect(field(compact, "Skew X")).toHaveValue("-4deg");
  await expect(field(compact, "Skew Y")).toHaveValue("7deg");
  const saved = async () => (await stored(page)).document.pages[0].nodes[id].styles.base.transform;
  expect(await saved()).toBe(css);

  await panel.locator("[data-expanded-controls] > summary").click();
  const third = panel.getByRole("group", { name: "Transform 3", exact: true });
  await field(third, "Rotate Z").fill("25°");
  await field(panel, "Exact origin").fill("25% 75% 5px");
  expect(await preview(page, id).evaluate(element => (element as HTMLElement).style.transformOrigin)).toBe("25% 75% 5px");
  await button(panel, "Remove transform 1").click();
  expect(await saved()).toEqual(["translateY(calc(10% + 2px))", "rotateZ(25deg)", "skew(-4deg, 7deg)"]);
  const search = panel.getByRole("searchbox", { name: "Search styles" });
  await search.fill("rotate");
  await panel.getByRole("region", { name: "Style search results" }).getByRole("button", { name: "Rotate Transform", exact: true }).click();
  await expect(field(compact, "Rotate")).toBeFocused();
  await expect(field(compact, "Rotate")).toHaveValue("25deg");
});

function effectFixture(backgroundImage: string, backgroundColor: string) {
  const { studio } = fixture([]);
  const parent = createBlock("pattern", "grid");
  parent.metadata = { label: "Pattern" };
  parent.styles.base = { display: "block", width: "300px", height: "144px", padding: "16px", backgroundImage };
  const target = createBlock("effect-target", "grid");
  target.metadata = { label: "Effect target" };
  target.styles.base = { display: "block", width: "240px", height: "100px", padding: "0", backgroundColor };
  target.parentId = parent.id;
  parent.childIds = [target.id];
  studio.rootIds = [parent.id];
  studio.nodes = { [parent.id]: parent, [target.id]: target };
  return { studio, target };
}

async function surfacePixels(page: Page, surface: Locator, points: [number, number][]) {
  const { width, height } = await surface.evaluate(element => ({
    width: (element as HTMLElement).offsetWidth,
    height: (element as HTMLElement).offsetHeight,
  }));
  const png = (await surface.screenshot({ scale: "css", animations: "disabled" })).toString("base64");
  return page.evaluate(async ({ png, points, width, height }) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const canvas = window.document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    return points.map(([x, y]) => Array.from(ctx.getImageData(
      Math.floor(x * image.width / width), Math.floor(y * image.height / height), 1, 1,
    ).data).slice(0, 3));
  }, { png, points, width, height });
}

test("Effects blur content and the backdrop independently", async ({ page }) => {
  const { studio, target } = effectFixture("repeating-linear-gradient(90deg, red 0 8px, cyan 8px 16px)", "rgb(255 255 255 / 10%)");
  const child = createBlock("ink", "grid");
  child.parentId = target.id;
  child.styles.base = { width: "80px", height: "90px", padding: "0", backgroundColor: "black" };
  target.childIds = [child.id];
  studio.nodes[child.id] = child;
  await openEditor(page, [studio]);
  await button(row(page, target.id), "Effect target").click();
  const surface = preview(page, target.id);
  const points: [number, number][] = [[78, 42], [162, 42], [170, 42]];
  const baseline = await surfacePixels(page, surface, points);
  expect(baseline[0]).toEqual([0, 0, 0]);
  expect(Math.abs(baseline[1][0] - baseline[2][0])).toBeGreaterThan(150);

  await button(page, "Add effect").click();
  await page.getByRole("menuitem", { name: "Filter", exact: true }).click();
  await expect(surface).toHaveCSS("filter", "blur(12px)");
  const contentBlur = await surfacePixels(page, surface, points);
  expect(Math.max(...contentBlur[0])).toBeGreaterThan(30);
  expect(Math.abs(contentBlur[1][0] - contentBlur[2][0])).toBeGreaterThan(150);

  await button(page, "Remove filter 1").click();
  await button(page, "Add effect").click();
  await page.getByRole("menuitem", { name: "Backdrop filter", exact: true }).click();
  await expect(surface).toHaveCSS("backdrop-filter", "blur(12px)");
  const backdropBlur = await surfacePixels(page, surface, points);
  expect(backdropBlur[0]).toEqual([0, 0, 0]);
  expect(Math.abs(backdropBlur[1][0] - backdropBlur[2][0])).toBeLessThan(25);
});

test("Rounded inset and mask compositing affect pixels while Layers can still select the same node", async ({ page }) => {
  const { studio, target } = effectFixture("linear-gradient(white, white)", "#005aff");
  await page.route("**/effect-mask.svg", route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100"><rect width="145" height="100" fill="black"/></svg>',
  }));
  await openEditor(page, [studio]);
  const choose = () => button(row(page, target.id), "Effect target").click();
  await choose();
  const surface = preview(page, target.id);
  const clip = stylePanel(page).locator('[data-style-section="Clipping & masking"]');
  await clip.getByRole("combobox", { name: "Clip path", exact: true }).selectOption("inset");
  await field(clip, "Inset top").fill("8px");
  await field(clip, "Inset right").fill("16px");
  await field(clip, "Inset bottom").fill("10px");
  await field(clip, "Inset left").fill("4px");
  await field(clip, "Round").fill("30px");
  await expect(surface).toHaveCSS("clip-path", "inset(8px 16px 10px 4px round 30px)");
  const corners: [number, number][] = [[6, 10], [34, 12], [230, 50]];
  expect(await surfacePixels(page, surface, corners)).toEqual([[255, 255, 255], [0, 90, 255], [255, 255, 255]]);

  await button(page, "Add mask").click();
  await page.getByRole("menuitem", { name: "Linear gradient mask" }).click();
  await button(page, "Add mask").click();
  await page.getByRole("menuitem", { name: "Image mask" }).click();
  await field(clip, "Mask image URL").fill("/effect-mask.svg");
  await button(clip, "Apply").click();
  const top = clip.getByRole("group", { name: "Mask 1", exact: true });
  const lower = clip.getByRole("group", { name: "Mask 2", exact: true });
  await lower.getByLabel("Mask mode").selectOption("alpha");
  await lower.getByLabel("Mask repeat").selectOption("repeat-x");
  await field(lower, "Exact mask size").fill("240px 100px");
  await expect(surface).toHaveCSS("mask-repeat", "no-repeat, repeat-x");
  await expect(surface).toHaveCSS("mask-size", "cover, 240px 100px");
  const maskPoints: [number, number][] = [[45, 47], [170, 47]];
  const add = await surfacePixels(page, surface, maskPoints);
  expect(add[1][0]).toBeLessThan(220);
  await top.getByLabel("Composite").selectOption("intersect");
  await expect(surface).toHaveCSS("mask-composite", "intersect, add");
  const intersect = await surfacePixels(page, surface, maskPoints);
  expect(intersect[0][0]).toBeLessThan(100);
  expect(intersect[1]).toEqual([255, 255, 255]);
  await field(top, "Stop 1 color alpha percentage").fill("0");
  expect(await surfacePixels(page, surface, maskPoints)).toEqual([[255, 255, 255], [255, 255, 255]]);
  await button(row(page, "pattern"), "Pattern").click();
  await choose();
  await expect(surface).toHaveAttribute("aria-pressed", "true");
  const chrome = page.locator('[data-chrome-for="effect-target"]');
  await expect(chrome).toBeVisible();
  await expect(button(chrome, "Move Effect target")).toBeVisible();
});

test("Style keeps selection context and collapsible headings usable at minimum width", async ({ page }) => {
  const { studio, second } = fixture();
  const heading = Object.values(studio.nodes).find((node) => node.type === "heading")!;
  const parent = studio.nodes[heading.parentId!];
  const parentName = String(parent.metadata?.label);
  const name = "An intentionally long nested heading for the editor selection context " + "LongLayerName".repeat(12);
  heading.metadata = { ...heading.metadata, label: name };
  parent.styles.mobile = { ...parent.styles.mobile, display: "none" };
  await openEditor(page, [studio, second]);

  const style = page.getByRole("tabpanel", { name: "Style" });
  const empty = style.getByText("Select an element on the canvas or in Layers to edit its style.");
  const viewport = style.locator('[data-slot="scroll-area-viewport"]');
  const layerName = style.getByText(name, { exact: true });
  const context = layerName.locator("..");
  const headings = style.getByRole("heading", { level: 2 });
  await expect(empty).toBeVisible();
  await preview(page, heading.id).press("Enter");
  await expect(preview(page, heading.id)).toHaveAttribute("aria-pressed", "true");
  await expect(context).toHaveText(name);
  await expect(style.getByRole("group", { name: "Style scope" })).toContainText("Desktop");
  await expect(headings).toHaveText(["Typography", "Layout & size", "Spacing", "Position & stacking", "Fills", "Border & outline", "Appearance", "Effects", "Clipping & masking", "Transform"]);

  const handle = page.locator('[data-slot="resizable-handle"][aria-orientation="vertical"]').last();
  await handle.press("End");
  await expect.poll(async () => Math.round((await style.boundingBox())!.width)).toBe(240);
  await expect(viewport).toHaveCount(1);
  expect(await layerName.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(style.getByRole("group", { name: "Style scope" }).getByText("Desktop", { exact: true })).toBeInViewport();
  expect(await viewport.evaluate((el) => el.scrollWidth)).toBe(await viewport.evaluate((el) => el.clientWidth));
  await style.locator("[data-expanded-controls] > summary").click();
  await expect(style.getByRole("combobox", { name: "Backface", exact: true })).toBeVisible();
  expect(await viewport.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

  const text = button(style, "Typography");
  const layout = button(style, "Layout & size");
  await viewport.evaluate((el) => { el.scrollTop = 100; });
  const viewportTop = (await viewport.boundingBox())!.y;
  expect(Math.abs((await text.boundingBox())!.y - viewportTop)).toBeLessThan(2);
  await viewport.evaluate((el) => { el.scrollTop = 0; });
  const before = (await layout.boundingBox())!.y;
  await text.press("Enter");
  await expect(text).toBeFocused();
  await expect(text).toHaveAttribute("aria-expanded", "false");
  await expect(text).toHaveCSS("outline-width", "2px");
  expect((await layout.boundingBox())!.y).toBeLessThan(before);
  await page.keyboard.press("Tab");
  await expect(layout).toBeFocused();
  await expect(layout).toBeInViewport();
  await expect(layout).toHaveCSS("outline-width", "2px");

  await button(page, "Tablet viewport").click();
  await expect(context).toHaveText(name);
  await expect(style.getByRole("group", { name: "Style scope" })).toContainText("Tablet");
  await button(page, "Mobile viewport").click();
  await expect(context).toHaveText(name);
  await expect(style.getByRole("group", { name: "Style scope" })).toContainText("Mobile");
  const ancestorNotice = style.getByText("Hidden on the canvas because an ancestor layer is hidden.");
  await expect(ancestorNotice).toBeVisible();
  await button(page, "Desktop viewport").click();
  await expect(ancestorNotice).toHaveCount(0);
  await button(row(page, parent.id), "Hide " + parentName).click();
  await button(row(page, parent.id), parentName).click();
  await expect(style.getByText("This layer is hidden on the canvas.")).toBeVisible();
  await button(row(page, heading.id), name).press("Space");
  await expect(button(row(page, heading.id), name)).toHaveAttribute("aria-current", "true");
  await expect(context).toHaveText(name);
  await expect(style.getByRole("group", { name: "Style scope" })).toContainText("Desktop");
  await expect(ancestorNotice).toBeVisible();
  await expect(preview(page, heading.id)).toHaveCount(0);

  const image = Object.values(studio.nodes).find((node) => node.type === "image")!;
  await preview(page, image.id).press("Enter");
  await expect(headings.first()).toHaveText("Framing");
  await button(row(page, studio.rootIds[0]), "Hero").click();
  await expect(headings.first()).toHaveText("Layout & size");
  await button(page, "About").click();
  await expect(empty).toBeVisible();
  await expect(headings).toHaveCount(0);
});

for (const compact of [false, true]) {
  test(`contextual Style navigation at ${compact ? "compact" : "240px"} width`, async ({ page }) => {
    if (compact) await page.setViewportSize({ width: 320, height: 700 });
    const { studio } = fixture(["hero"]);
    const nodes = Object.values(studio.nodes);
    const heading = nodes.find(node => node.type === "heading")!;
    const image = nodes.find(node => node.type === "image")!;
    const name = "A long heading inside the Hero preset for keyboard navigation";
    heading.metadata = { ...heading.metadata, label: name };
    await openEditor(page, [studio]);
    if (!compact) await resizeInspector(page, 240);
    const panel = stylePanel(page);
    const search = panel.getByRole("searchbox", { name: "Search styles" });
    const scroll = panel.locator('[data-slot="scroll-area-viewport"]');
    const results = panel.getByRole("region", { name: "Style search results" });
    const dialog = page.getByRole("dialog", { name: "Inspector" });
    const open = async () => { if (compact) await button(page, "Open Inspector").press("Enter"); };
    const close = async () => { if (compact) await button(dialog, "Close").press("Enter"); };
    const noOverflow = async () => {
      await expect(scroll).toHaveCount(1);
      for (const area of [panel, scroll]) {
        expect(await area.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      }
    };
    await open();
    await expect(panel.getByText(/Select an element/)).toBeVisible();
    await expect(search).toHaveCount(0);
    await close();
    await preview(page, heading.id).press("Enter");
    await open();
    await panel.press("Tab");
    await expect(panel.getByText(name, { exact: true })).toBeFocused();
    await expect(page.getByRole("tooltip", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await button(panel, "Typography").press("Enter");
    await search.fill("tracking");
    await search.press("ArrowDown");
    const match = results.getByRole("button", { name: /Letter spacing/ });
    await expect(match).toBeFocused();
    await expect(match).not.toHaveCSS("box-shadow", "none");
    await noOverflow();
    await match.press("Enter");
    const tracking = field(panel, "Letter spacing");
    await expect(tracking).toBeFocused();
    await expect(tracking).toBeInViewport({ ratio: 1 });
    await expect(button(panel, "Typography")).toHaveAttribute("aria-expanded", "true");
    await tracking.fill("2px");
    await tracking.press("Enter");
    await expect(preview(page, heading.id).locator("h1")).toHaveCSS("letter-spacing", "2px");
    await button(panel, "Jump to Paint").press("Enter");
    await expect(button(panel, "Fills")).toBeFocused();
    await button(page, "More properties").press("Enter");
    await page.getByRole("menuitem", { name: "Position & stacking" }).press("Enter");
    await expect(button(panel, "Position & stacking")).toBeFocused();
    await search.fill("custom weight");
    await search.press("Enter");
    await expect(field(panel, "Custom weight")).toBeFocused();
    await expect(field(panel, "Custom weight")).toBeInViewport({ ratio: 1 });
    await search.fill("tracking");
    await close();
    if (compact) await button(page, "Open Layers").press("Enter");
    await row(page, image.id).locator("[data-layer-select]").press("Enter");
    if (compact) await button(page.getByRole("dialog", { name: "Layers" }), "Close").press("Enter");
    await open();
    await expect(search).toHaveValue("tracking");
    await expect(results.getByText("No matching styles.")).toBeVisible();
    await expect(match).toHaveCount(0);
    await expect(button(panel, "Jump to Type")).toHaveCount(0);
    await expect(button(panel, "Jump to Motion")).toHaveCount(0);
    await search.press("Escape");
    await expect(panel.getByRole("heading").first()).toHaveText("Framing");
    await expect(button(panel, "Jump to Paint")).toBeVisible();
    await noOverflow();
    await close();
    await button(page, "Undo").press("Enter");
    await expect(preview(page, heading.id).locator("h1")).not.toHaveCSS("letter-spacing", "2px");
    await button(page, "Redo").press("Enter");
    await expect(savedStatus(page)).toBeVisible();
    await page.reload();
    await expect(preview(page, heading.id).locator("h1")).toHaveCSS("letter-spacing", "2px");
  });
}

test("compound arrangement reports each responsive source and clears only the active properties", async ({ page }) => {
  const { studio } = fixture([]);
  const box = createBlock("responsive-box", "box");
  box.styles = {
    base: { display: "flex" },
    tablet: { flexDirection: "column" },
    mobile: { display: "block", gap: "12px" },
  };
  studio.rootIds.push(box.id);
  studio.nodes[box.id] = box;
  await openEditor(page, [studio]);
  await button(row(page, box.id), "Box").click();

  const arrangement = stylePanel(page).getByRole("group", { name: "Arrange children", exact: true });
  const reset = restoreStyle(page, "Arrange children");
  const frame = preview(page, box.id);
  await button(page, "Mobile viewport").click();
  await expect(arrangement.getByText("Mixed sources")).toBeVisible();
  await expect(arrangement.getByText("Display · Changed on Mobile")).toBeVisible();
  await expect(arrangement.getByText("Flex direction · From Tablet")).toBeVisible();
  await expect(reset).toHaveAccessibleName("Restore Desktop display · flex");
  await reset.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Restore Desktop display · flex");
  await reset.click();
  await expect(frame).toHaveCSS("display", "flex");
  await expect(frame).toHaveCSS("flex-direction", "column");
  await expect(arrangement.getByText("Display · From Desktop")).toBeVisible();
  await expect(reset).toHaveCount(0);
  expect((await stored(page)).document.pages[0].nodes[box.id].styles).toEqual({
    ...box.styles,
    mobile: { gap: "12px" },
  });

  await button(page, "Tablet viewport").click();
  await expect(arrangement.getByText("Flex direction · Changed on Tablet")).toBeVisible();
  await expect(reset).toHaveAccessibleName("Restore default · Flex direction");
  await reset.click();
  await expect(frame).toHaveCSS("flex-direction", "row");
  await expect(arrangement.getByText("Flex direction · Default")).toBeVisible();
});

test("keyboard arrangement and alignment diagrams match the two-button preview and undo at minimum width", async ({ page }) => {
  const { studio } = fixture([]);
  const pair = createBlock("button-pair", "grid");
  pair.metadata = { label: "Button pair" };
  pair.styles = {
    base: { height: "160px", gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
    tablet: { gridTemplateColumns: "1fr 2fr", gap: "8px 12px" },
    mobile: { display: "block" },
  };
  const first = createBlock("first-button", "button", { buttonLabel: "Learn more" });
  const second = createBlock("second-button", "button", { buttonLabel: "Get started" });
  pair.childIds = [first.id, second.id];
  first.parentId = second.parentId = pair.id;
  studio.rootIds.push(pair.id);
  Object.assign(studio.nodes, { [pair.id]: pair, [first.id]: first, [second.id]: second });
  await openEditor(page, [studio]);
  await button(row(page, pair.id), "Button pair").click();

  const panel = page.locator("#inspector");
  const divider = panel.locator('xpath=preceding-sibling::*[@role="separator"][1]');
  for (let step = 0; step < 5; step++) await divider.press("ArrowRight");
  await expect.poll(() => panel.evaluate((element) => element.clientWidth)).toBe(240);
  const viewport = panel.locator('[data-slot="scroll-area-viewport"]').filter({ has: button(page, "Layout & size") });
  await expect.poll(() => viewport.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  const arrangement = panel.getByRole("group", { name: "Arrangement", exact: true });
  const choice = (name: string) => button(arrangement, name);
  const center = (axis: string) => button(panel.getByRole("group", { name: axis + " choices", exact: true }), "Center");
  const frame = preview(page, pair.id);
  const gap = field(page, "Gap amount");
  const gapDiagram = panel.locator("[data-gap-diagram]");
  const undo = button(page, "Undo");
  const expectSelected = async (name: string, mode: string) => {
    await expect(choice(name)).toHaveAttribute("aria-pressed", "true");
    await expect(choice(name).locator("[data-layout-diagram]")).toHaveAttribute("data-layout-diagram", mode);
  };
  const geometry = () => frame.evaluate((element) => {
    const [a, b] = [...element.querySelectorAll(":scope > [data-node-id]")].map((child) => child.getBoundingClientRect());
    const bounds = element.getBoundingClientRect();
    const scale = bounds.width / parseFloat(getComputedStyle(element).width);
    return {
      columnGap: Math.round((b.left - a.right) / scale),
      rowGap: Math.round((b.top - a.bottom) / scale),
      sameTop: Math.abs(a.top - b.top) < 1,
      sameCenter: Math.abs((a.left + a.right) - (b.left + b.right)) < 1,
      centered: Math.abs((a.left + b.right) - (bounds.left + bounds.right)) < 1,
    };
  });

  await expectSelected("Free", "block");
  await expect(gap).toHaveCount(0);
  await choice("Row").press("Space");
  await expect(choice("Row")).toBeFocused();
  expect(await choice("Row").evaluate((element) => element.matches(":focus-visible"))).toBe(true);
  await expect(choice("Row")).not.toHaveCSS("box-shadow", "none");
  await expectSelected("Row", "row");
  await expect(center("Distribute horizontally").locator('[data-layout-diagram="row"]')).toHaveCSS("justify-content", "center");
  await center("Distribute horizontally").press("Enter");
  await center("Align vertically").press("Space");
  await expect(gapDiagram).toHaveAttribute("data-gap-diagram", "horizontal");
  await expect(panel.getByRole("combobox", { name: "Gap amount unit" })).toHaveValue("px");
  await gap.pressSequentially("16");
  await gap.press("Tab");
  await expect(frame).toHaveCSS("gap", "16px");
  await expect.poll(geometry).toMatchObject({ sameTop: true, centered: true, columnGap: 16 });
  await gap.fill("-1");
  await expect(gap).toHaveAccessibleDescription(/Enter a nonnegative amount/);
  await expect(frame).toHaveCSS("gap", "16px");
  await gap.press("Escape");

  await choice("Row").press("Tab");
  await expect(choice("Column")).toBeFocused();
  await page.keyboard.press("Enter");
  await expectSelected("Column", "column");
  await expect(center("Distribute vertically").locator('[data-layout-diagram="column"]')).toHaveCSS("flex-direction", "column");
  await expect(gapDiagram).toHaveAttribute("data-gap-diagram", "vertical");
  await expect(frame).toHaveCSS("flex-direction", "column");
  await expect.poll(geometry).toMatchObject({ sameCenter: true, rowGap: 16 });

  await page.keyboard.press("Tab");
  await expect(choice("Grid")).toBeFocused();
  await page.keyboard.press("Space");
  await expectSelected("Grid", "grid");
  await expect(field(page, "Column count")).toHaveValue("2");
  await expect(choice("Grid").locator("[data-layout-diagram]")).toHaveCSS("display", "grid");
  await expect(gapDiagram).toHaveAttribute("data-gap-diagram", "horizontal");
  await expect(frame).toHaveCSS("display", "grid");
  await expect.poll(geometry).toMatchObject({ sameTop: true, columnGap: 16 });
  await button(panel.getByRole("group", { name: "Column presets" }), "1").press("Enter");
  await expect(field(page, "Column count")).toHaveValue("1");
  await expect.poll(async () => (await geometry()).rowGap).toBeGreaterThanOrEqual(16);
  await undo.click();
  await expect(field(page, "Column count")).toHaveValue("2");
  await undo.click();
  await expectSelected("Column", "column");
  await expect.poll(geometry).toMatchObject({ sameCenter: true, rowGap: 16 });
  await undo.click();
  await expectSelected("Row", "row");
  await expect.poll(geometry).toMatchObject({ sameTop: true, centered: true, columnGap: 16 });
  expect(await frame.locator(":scope > [data-node-id]").evaluateAll((children) => children.map((child) =>
    child.getAttribute("data-node-id")))).toEqual(pair.childIds);
  const saved = (await stored(page)).document.pages[0].nodes;
  expect(saved[pair.id].childIds).toEqual(pair.childIds);
  expect(saved[pair.id].styles.tablet).toEqual(pair.styles.tablet);
  expect(saved[pair.id].styles.mobile).toEqual(pair.styles.mobile);
});

test("common Layout controls preserve custom values, group edits for undo, and fit the narrow inspector", async ({ page }) => {
  const { studio } = fixture(["hero"]);
  const root = studio.nodes[studio.rootIds[0]];
  Object.assign(root.styles.base, { width: "clamp(200px, 80%, 720px)", padding: "1rem 2rem", gap: "1rem 3rem" });
  await openEditor(page, [studio]);
  await button(row(page, root.id), "Hero").click();
  const frame = preview(page, root.id);
  const panel = button(page, "Layout & size").locator("xpath=ancestor::aside[1]");
  const layout = button(page, "Layout & size").locator("xpath=ancestor::section[1]");
  const advanced = layout.locator("details");
  const choice = (group: string, name: string) => button(layout.getByRole("group", { name: group, exact: true }), name);
  const css = (name: string) => advanced.getByRole("textbox", { name, exact: true });
  await expect(advanced).not.toHaveAttribute("open", "");
  await expect(layout.getByRole("group", { name: "Width", exact: true })).toContainText("Custom");
  await expect(field(page, "Column count")).toHaveAttribute("placeholder", "Custom");
  await expect(field(page, "Gap amount")).toHaveAttribute("placeholder", "Custom");
  await expect(layout.getByRole("group", { name: "Gap", exact: true })).toContainText("Custom · 1rem 3rem");
  const handle = page.locator('[data-slot="resizable-handle"][aria-orientation="vertical"]').last();
  const bounds = (await handle.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 150, bounds.y + bounds.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width)).toBe(240);
  await openAdvanced(page);
  await expect(css("Width")).toHaveValue(String(root.styles.base.width));
  await expect(css("Grid columns")).toHaveValue(String(root.styles.base.gridTemplateColumns));
  for (const viewport of await panel.locator('[data-slot="scroll-area-viewport"]').all()) {
    expect(await viewport.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const layoutViewport = layout.locator('xpath=ancestor::div[@data-slot="scroll-area-viewport"]');
  await layoutViewport.evaluate((element) => { element.scrollTop = 120; });
  const heading = button(layout, "Layout & size");
  expect(Math.abs((await heading.boundingBox())!.y - (await layoutViewport.boundingBox())!.y)).toBeLessThan(2);
  await advanced.locator("summary").click();
  await button(page, "Tablet viewport").click();
  await button(page, "Mobile viewport").click();
  await button(page, "Desktop viewport").click();
  expect((await stored(page)).document.pages[0].nodes[root.id]).toEqual(root);

  await button(page, "Tablet viewport").click();
  await choice("Arrangement", "Row").click();
  await choice("Arrangement", "Grid").click();
  await restoreStyle(layout, "Arrange children").click();
  expect((await stored(page)).document.pages[0].nodes[root.id].styles.tablet).toEqual(root.styles.tablet);
  await button(page, "Desktop viewport").click();
  await choice("Column presets", "2").click();
  await expect(field(page, "Column count")).toHaveValue("2");
  const beforeInvalidCount = (await stored(page)).document;
  await field(page, "Column count").fill("0");
  await expect(field(page, "Column count")).toHaveAttribute("aria-invalid", "true");
  await expect(field(page, "Column count")).toHaveAccessibleDescription("Enter a whole number from 1 to 1000.");
  expect((await stored(page)).document).toEqual(beforeInvalidCount);
  await field(page, "Column count").press("Escape");
  await expect(field(page, "Column count")).toHaveValue("2");
  await choice("Arrangement", "Column").click();
  await expect(frame).toHaveCSS("display", "flex");
  await expect(frame).toHaveCSS("flex-direction", "column");
  await button(page, "Undo").click();
  await expect(frame).toHaveCSS("display", "grid");
  await button(page, "Redo").click();
  await expect(frame).toHaveCSS("flex-direction", "column");
  expect(await frame.locator(":scope > [data-node-id]").evaluateAll((children) => children.map((el) => el.getAttribute("data-node-id")))).toEqual(root.childIds);

  await choice("Align horizontally choices", "Center").press("Enter");
  await expect(frame).toHaveCSS("align-items", "center");
  await choice("Distribute vertically choices", "Spread out").click();
  await expect(frame).toHaveCSS("justify-content", "space-between");
  await field(page, "Gap amount").pressSequentially("24");
  await expect(frame).toHaveCSS("gap", "24px");
  await button(page, "Undo").click();
  await expect(frame).toHaveCSS("gap", "16px 48px");
  await button(page, "Redo").click();
  await expect(frame).toHaveCSS("gap", "24px");
  await button(page, "Link padding sides").click();
  await field(page, "Padding all sides").fill("0.5");
  await expect(frame).toHaveCSS("padding", "8px");
  await button(page, "Unlink padding sides").click();
  await field(page, "Padding left").fill("2");
  await expect(frame).toHaveCSS("padding-left", "32px");
  await expect(frame).toHaveCSS("padding-top", "8px");
  await choice("Width choices", "Fill available space").click();
  await expect.poll(() => frame.evaluate((el) => (el as HTMLElement).style.width)).toBe("100%");
  await choice("Width choices", "Fixed size").click();
  await field(page, "Width value").fill("360");
  await expect(frame).toHaveCSS("width", "360px");
  await choice("Width choices", "Fit content").click();
  await expect.poll(() => frame.evaluate((el) => (el as HTMLElement).style.width)).toBe("fit-content");
});

test("sizes a button inside a card and preserves spacing through undo and reload", async ({ page }) => {
  const { studio } = fixture([]);
  const card = createBlock("sizing-card", "box", {});
  card.metadata = { label: "Sizing card", appearance: "preset-card" };
  card.styles.base = { width: "480px", display: "block" };
  const child = createBlock("sizing-button", "button", { buttonLabel: "Continue" });
  child.parentId = card.id;
  card.childIds = [child.id];
  studio.rootIds = [card.id];
  studio.nodes = { [card.id]: card, [child.id]: child };
  await openEditor(page, [studio]);

  const cardFrame = preview(page, card.id);
  const childFrame = preview(page, child.id);
  const childSurface = childFrame.locator("[data-style-surface]");
  const measure = () => childSurface.evaluate(element => (element as HTMLElement).offsetWidth);
  const layout = stylePanel(page).getByRole("button", { name: "Layout & size", exact: true }).locator("xpath=ancestor::section[1]");
  const choice = (axis: string, name: string) => button(layout.getByRole("group", { name: axis + " choices", exact: true }), name);
  const selectCard = () => button(row(page, card.id), "Sizing card").click();
  const selectChild = () => childFrame.press("Enter");

  await selectCard();
  await expect(stylePanel(page).getByRole("group", { name: "Inner spacing (padding)", exact: true })).toBeVisible();
  await field(page, "Padding all sides").fill("16");
  await expect(cardFrame).toHaveCSS("padding", "16px");

  await selectChild();
  await expect(stylePanel(page).getByText("Inside Button", { exact: true })).toBeVisible();
  await field(page, "Padding all sides").fill("9");
  await expect(childSurface).toHaveCSS("padding", "9px");
  await expect(cardFrame).toHaveCSS("padding", "16px");
  const fit = choice("Width", "Fit content");
  const fill = choice("Width", "Fill available space");
  const fixed = choice("Width", "Fixed size");
  for (const mode of [fit, fill, fixed]) await expect(mode.locator("[data-size-diagram]")).toBeVisible();
  await expect(choice("Height", "Fill available space")).toHaveCount(0);
  await fit.press("Enter");
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  const fitted = await childFrame.evaluate((element) => (element as HTMLElement).offsetWidth);
  expect(fitted).toBeGreaterThan(0);
  expect(fitted).toBeLessThan(446);
  await expect.poll(measure).toBe(fitted);
  await fill.click();
  await expect(childFrame).toHaveCSS("width", "446px");
  await expect.poll(measure).toBe(446);
  await fixed.click();
  await field(page, "Width value").fill("180");
  await expect(childFrame).toHaveCSS("width", "180px");
  await expect.poll(measure).toBe(180);
  test.info().annotations.push({ type: "Measured Button widths", description: `Fit ${fitted}px, Fill 446px, Fixed 180px` });
  await field(page, "Width value").fill("-10");
  await expect(field(page, "Width value")).toHaveAttribute("aria-invalid", "true");
  await expect(childFrame).toHaveCSS("width", "180px");
  await field(page, "Width value").press("Escape");
  const unit = layout.getByRole("combobox", { name: "Width value unit" });
  await unit.selectOption("%");
  await field(page, "Width value").fill("100");
  await expect(childFrame).toHaveCSS("width", "446px");
  await expect(fixed).toHaveAttribute("aria-pressed", "true");

  await selectCard();
  await button(stylePanel(page), "Unlink padding sides").click();
  await field(page, "Padding bottom").fill("24");
  const expectPadding = async (bottom: string) => {
    for (const side of ["top", "right", "bottom", "left"]) {
      const amount = side === "bottom" ? bottom : "16";
      await expect(field(page, "Padding " + side)).toHaveValue(amount);
      await expect(cardFrame).toHaveCSS("padding-" + side, amount + "px");
    }
  };
  await expectPadding("24");
  const link = button(stylePanel(page), "Link padding sides");
  const hint = "Linking applies the top value (16 px) to all sides.";
  await expect(stylePanel(page).getByText(hint, { exact: true })).toBeVisible();
  await expect(link).toHaveAccessibleDescription(hint);
  await link.press("Enter");
  await expect(field(page, "Padding all sides")).toHaveValue("16");
  await expect(cardFrame).toHaveCSS("padding", "16px");
  await button(page, "Undo").click();
  await expectPadding("24");
  await button(page, "Redo").click();
  await expect(cardFrame).toHaveCSS("padding", "16px");
  await button(page, "Undo").click();
  await expectPadding("24");

  await choice("Height", "Fixed size").click();
  await field(page, "Height value").fill("320");
  await selectChild();
  await choice("Height", "Fill available space").click();
  await expect(childFrame).toHaveCSS("height", "278px");

  const customWidth = "calc(100% - 40px)";
  await openAdvanced(page);
  const advancedWidth = layout.locator("details").getByRole("textbox", { name: "Width", exact: true });
  await advancedWidth.fill(customWidth);
  await expect(childFrame).toHaveCSS("width", "406px");
  await expect(layout.getByText("Custom · " + customWidth, { exact: true })).toBeVisible();
  await expect(stylePanel(page).getByRole("group", { name: "Outer spacing (margin)", exact: true })).toBeVisible();
  await field(page, "Margin all sides").fill("-8");
  await expect(childFrame).toHaveCSS("margin", "-8px");
  await expect(childSurface).toHaveCSS("padding", "9px");
  expect((await stored(page)).document.pages[0].nodes[child.id].styles.base).toMatchObject({ width: customWidth, margin: "-8px" });

  await page.reload();
  await selectChild();
  await expect(childFrame).toHaveCSS("width", "406px");
  await expect(childFrame).toHaveCSS("margin", "-8px");
  await expect(field(page, "Margin all sides")).toHaveValue("-8");
  await openAdvanced(page);
  await expect(advancedWidth).toHaveValue(customWidth);
});

test("image constraints, scroll-axis styles, sticky and overlapping siblings affect the preview", async ({ page }) => {
  const { studio } = fixture([]);
  const scroller = createBlock("scroller", "box");
  scroller.metadata = { label: "Scroller", appearance: "preset-card" };
  scroller.styles.base = { display: "block", width: "360px", height: "160px", padding: "0px", borderWidth: 0 };
  const sticky = createBlock("sticky-heading", "heading");
  sticky.styles.base = { height: "36px", backgroundColor: "white" };
  const image = createBlock("ratio-image", "image", {
    alt: "Ratio sample",
    imageUrl: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="tan"/%3E%3C/svg%3E',
  });
  const overlay = createBlock("overlapping-heading", "heading");
  overlay.styles.base = { position: "absolute", inset: "0 auto auto 0", width: "160px", height: "36px", backgroundColor: "pink" };
  const spacer = createBlock("spacer", "divider");
  spacer.styles.base = { width: "500px", maxWidth: "none", height: "300px" };
  const children = [sticky, overlay, image, spacer];
  for (const node of children) node.parentId = scroller.id;
  scroller.childIds = children.map(node => node.id);
  studio.rootIds = [scroller.id];
  studio.nodes = Object.fromEntries([scroller, ...children].map(node => [node.id, node]));
  await openEditor(page, [studio]);

  const panel = stylePanel(page);
  const select = (id: string) => row(page, id).locator("[data-layer-select]").click();
  const combo = (name: string) => panel.getByRole("combobox", { name, exact: true });
  await select(image.id);
  await openAdvanced(page);
  await field(panel, "Width").fill("300px");
  await field(panel, "Min width").fill("180px");
  await field(panel, "Max width").fill("240px");
  await field(panel, "Aspect ratio").fill("2 / 1");
  const imageElement = preview(page, image.id).getByRole("img");
  await expect(imageElement).toHaveCSS("width", "240px");
  await expect(imageElement).toHaveCSS("height", "120px");
  await field(panel, "Width").fill("100px");
  await expect(imageElement).toHaveCSS("width", "180px");
  await expect(imageElement).toHaveCSS("height", "90px");
  await field(panel, "Min height").fill("100px");
  await expect(imageElement).toHaveCSS("height", "100px");
  await field(panel, "Max height").fill("110px");
  await field(panel, "Width").fill("240px");
  await expect(imageElement).toHaveCSS("height", "110px");
  await field(panel, "Max height").fill("");
  await field(panel, "Max height").press("Enter");
  await expect(imageElement).toHaveCSS("height", "120px");

  await select(scroller.id);
  const parent = preview(page, scroller.id);
  const outerWidth = () => parent.evaluate(element => (element as HTMLElement).offsetWidth);
  await field(panel, "Padding all sides").fill("10");
  await combo("Box sizing").selectOption("content-box");
  await expect.poll(outerWidth).toBe(380);
  await combo("Box sizing").selectOption("border-box");
  await expect.poll(outerWidth).toBe(360);
  await field(panel, "Padding all sides").fill("0");
  await combo("Overflow X").selectOption("hidden");
  await combo("Overflow Y").selectOption("auto");
  await combo("Isolation").selectOption("isolate");
  await expect(parent).toHaveCSS("overflow-x", "hidden");
  await expect(parent).toHaveCSS("overflow-y", "auto");
  await expect(parent).toHaveCSS("isolation", "isolate");

  await select(sticky.id);
  await combo("Position").selectOption("static");
  await expect(field(panel, "Top")).toHaveCount(0);
  await combo("Position").selectOption("sticky");
  await field(panel, "Top").fill("0");
  await field(panel, "Z-index").fill("2");
  const topSibling = () => parent.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.left + 60, rect.top + 14)?.closest("[data-node-id]")?.getAttribute("data-node-id");
  });
  await expect.poll(topSibling).toBe(sticky.id);
  await select(overlay.id);
  await field(panel, "Z-index").fill("3");
  await expect.poll(topSibling).toBe(overlay.id);

  const stickyOffset = () => parent.evaluate((element, id) => {
    const heading = element.querySelector(`[data-node-id="${id}"]`)!;
    return Math.round(heading.getBoundingClientRect().top - element.getBoundingClientRect().top);
  }, sticky.id);
  await parent.evaluate(element => { element.scrollTop = 125; });
  await expect.poll(() => parent.evaluate(element => element.scrollTop)).toBe(125);
  await expect.poll(stickyOffset).toBe(0);

  await select(sticky.id);
  await combo("Position").selectOption("relative");
  await combo("Float").selectOption("left");
  await select(image.id);
  await combo("Clear").selectOption("both");
  await expect(preview(page, sticky.id)).toHaveCSS("float", "left");
  await expect(preview(page, image.id)).toHaveCSS("clear", "both");
  await select(scroller.id);
  await combo("Display").selectOption("flex");
  await select(image.id);
  await expect(combo("Float")).toHaveCount(0);
  await expect(combo("Clear")).toHaveCount(0);
});

test("a single Mobile margin reset preserves the other three sides and their sources", async ({ page }) => {
  const { studio } = fixture([]);
  const heading = createBlock("responsive-spacing", "heading");
  heading.styles = { base: { margin: "-4px auto 8px 2dvw" }, mobile: { margin: "12px 6px 16px 8px" } };
  studio.nodes[heading.id] = heading;
  studio.rootIds = [heading.id];
  await openEditor(page, [studio]);
  const select = () => row(page, heading.id).locator("[data-layer-select]").click();
  const panel = stylePanel(page);
  const frame = preview(page, heading.id);
  await select();
  await expect(field(panel, "Margin right")).toHaveValue("auto");
  await expect(field(panel, "Margin left")).toHaveValue("2");
  await expect(panel.getByRole("combobox", { name: "Margin left unit", exact: true })).toHaveValue("dvw");
  await button(page, "Mobile viewport").click();
  await restoreStyle(panel, "Margin top").click();
  await expect(frame).toHaveCSS("margin-top", "-4px");
  await expect(frame).toHaveCSS("margin-right", "6px");
  await expect(frame).toHaveCSS("margin-bottom", "16px");
  await expect(frame).toHaveCSS("margin-left", "8px");
  await expect(restoreStyle(panel, "Margin top")).toHaveCount(0);
  await expect(restoreStyle(panel, "Margin right")).toBeVisible();
  await button(page, "Undo").click();
  await expect(frame).toHaveCSS("margin-top", "12px");
  await button(page, "Redo").click();
  await expect(frame).toHaveCSS("margin-top", "-4px");
  await expect.poll(async () => (await stored(page)).document.pages[0].nodes[heading.id].styles).toEqual({
    base: { margin: "-4px auto 8px 2dvw" },
    mobile: { marginRight: "6px", marginBottom: "16px", marginLeft: "8px" },
  });
  await page.reload();
  await select();
  await button(page, "Mobile viewport").click();
  await expect(frame).toHaveCSS("margin-top", "-4px");
  await expect(frame).toHaveCSS("margin-bottom", "16px");
});

test("older standalone Card survives selection, scoped reset, duplication and reload", async ({ page }) => {
  const { studio } = fixture([]);
  const card = createBlock("older-card", "card");
  const customWidth = "clamp(12rem, 85%, 29rem)";
  card.styles = { base: { width: customWidth, opacity: ".85" }, mobile: { opacity: ".6" } };
  studio.nodes[card.id] = card;
  studio.rootIds = [card.id];
  await openEditor(page, [studio], 2);
  const panel = stylePanel(page);
  const opacity = field(panel, "Opacity percentage");
  const original = preview(page, card.id);
  const surface = original.locator("[data-slot=card]");
  await row(page, card.id).locator("[data-layer-select]").click();
  await expect(surface).toHaveCSS("opacity", "0.85");
  await button(page, "Mobile viewport").click();
  await expect(opacity).toHaveValue("60");
  await expect(surface).toHaveCSS("opacity", "0.6");
  expect((await stored(page)).document.pages[0].nodes[card.id].styles).toEqual(card.styles);
  await expect(button(page, "Undo")).toBeDisabled();
  await opacity.fill("40");
  await opacity.press("Enter");
  await expect(surface).toHaveCSS("opacity", "0.4");
  await restoreStyle(panel, "Opacity").click();
  await expect(surface).toHaveCSS("opacity", "0.85");
  await button(page, "Undo").click();
  await expect(surface).toHaveCSS("opacity", "0.4");
  await button(page, "Redo").click();
  await expect(surface).toHaveCSS("opacity", "0.85");
  await button(panel, "Duplicate selected layer").click();
  const copyId = (await stored(page)).document.pages[0].rootIds[1];
  await opacity.fill("20");
  await opacity.press("Enter");
  await expect(preview(page, copyId).locator("[data-slot=card]")).toHaveCSS("opacity", "0.2");
  await expect(surface).toHaveCSS("opacity", "0.85");
  await expect(savedStatus(page)).toBeVisible();
  await page.reload();
  await expect(savedStatus(page)).toBeVisible();
  await button(page, "Mobile viewport").click();
  await expect(preview(page, copyId).locator("[data-slot=card]")).toHaveCSS("opacity", "0.2");
  const { nodes } = (await stored(page)).document.pages[0];
  expect(nodes[copyId].styles.base.width).toBe(customWidth);
  expect(nodes[card.id].styles.mobile?.opacity).toBeUndefined();
});

test("conditioned button paint and animation reach the label and leave selection controls usable", async ({ page }) => {
  const { studio } = fixture([]);
  const container = createBlock("container", "grid", {});
  container.styles.base = { display: "grid", width: "300px", padding: 0, containerType: "inline-size", opacity: 0.7 };
  const child = createBlock("conditioned", "button", { buttonLabel: "Continue" });
  child.styles.base = { order: 2, opacity: 0.9, width: "170px", padding: "13px" };
  child.parentId = container.id;
  container.childIds = [child.id];
  child.rules = [{ breakpoint: "base", when: {
    colorScheme: "dark", container: { nodeId: container.id, axis: "inline", min: 300, max: 300 },
  }, styles: { opacity: 0.3, transform: ["rotate(0deg)", "scale(1)"], animationName: "fade", animationDuration: "10s", animationPlayState: "paused" } }];
  child.keyframes = [{ name: "fade", stops: [{ offset: 0, styles: { outlineOffset: "3px" } }, { offset: 100, styles: { outlineOffset: "7px" } }] }];
  studio.rootIds = [container.id];
  studio.nodes = { [container.id]: container, [child.id]: child };
  await page.emulateMedia({ colorScheme: "dark" });
  await openEditor(page, [studio]);
  const item = preview(page, child.id);
  const label = item.locator("[data-style-surface]");
  await item.press("Enter");
  await expect(item).toHaveCSS("order", "2");
  await expect(item).toHaveCSS("padding", "0px");
  await expect(label).toHaveCSS("padding", "13px");
  await expect(label).toHaveCSS("opacity", "0.3");
  await expect(field(stylePanel(page), "Opacity percentage")).toHaveValue("30");
  await expect(label).toHaveCSS("outline-offset", "3px");
  const chrome = page.locator('[data-chrome-for="conditioned"]');
  await expect(chrome).toHaveCSS("opacity", "1");
  expect(await chrome.evaluate(el => el.closest("[data-node-id]") === null)).toBe(true);
  await button(chrome, "Edit button link").click();
  await expect(page.getByRole("dialog", { name: "Button link" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(label).toHaveCSS("opacity", "0.9");
  await expect(field(stylePanel(page), "Opacity percentage")).toHaveValue("90");
  await expect(button(page, "Undo")).toBeDisabled();
});
