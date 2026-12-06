import { expect, test, type Page } from "@playwright/test";
import { createBlock } from "../src/lib/builder-presets";
import { editorStorageKey, emptyDocument } from "../src/lib/builder-storage";
import type { PageDocument, SiteDocument } from "../src/lib/builder-document";
import { stylePanel, restoreStyle } from "./inspector-controls";

const surface = (page: Page) => page.locator('article [data-node-id="action"] > [data-style-surface]');
const select = (page: Page, label: string) => stylePanel(page).getByRole("combobox", { name: label, exact: true });
const field = (page: Page, label: string) => stylePanel(page).getByRole("textbox", { name: label, exact: true });
const saved = (page: Page) => page.getByRole("status").filter({ hasText: /^All changes saved$/ });
async function stored(page: Page) {
  await expect(saved(page)).toBeVisible();
  return page.evaluate(key => (JSON.parse(localStorage.getItem(key)!).document as SiteDocument).pages[0], editorStorageKey);
}
async function layer(page: Page, id: string) {
  await page.locator(`[data-layer-node-id="${id}"]`).getByRole("button", { name: id, exact: true }).click();
}
async function open(page: Page, prepare?: (doc: PageDocument) => void) {
  const parent = createBlock("container", "grid");
  parent.metadata = { label: "container" };
  parent.styles.base = { display: "grid", width: "480px", height: "200px", padding: 0 };
  const action = createBlock("action", "button", { buttonLabel: "Continue" });
  action.metadata = { label: "action" };
  action.parentId = parent.id;
  action.styles.base = { outlineStyle: "solid", outlineWidth: "1px", outlineColor: "rgb(0, 0, 255)", opacity: 1 };
  parent.childIds = [action.id];
  const doc: PageDocument = { id: "studio", name: "Studio", title: "Studio", slug: "studio", rootIds: [parent.id], nodes: { container: parent, action } };
  prepare?.(doc);
  await page.addInitScript(({ key, doc }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ document: { ...doc }, selectedPageId: "studio" }));
  }, { key: editorStorageKey, doc: { ...emptyDocument, pages: [doc] } });
  await page.goto("/");
  await expect(saved(page)).toBeVisible();
  await layer(page, "action");
}
async function commit(page: Page, label: string, value: string) {
  await field(page, label).fill(value);
  await field(page, label).press("Tab");
}

test("block-axis containment and real active and focus selectors", async ({ page }) => {
  await open(page, doc => {
    doc.nodes.container.styles.base.containerType = "size";
    doc.nodes.container.styles.base.containerName = "feature-grid";
    const unrelated = createBlock("unrelated", "grid");
    unrelated.styles.base = { containerType: "size", width: "100px", height: "100px" };
    doc.nodes.unrelated = unrelated;
    doc.rootIds.push(unrelated.id);
  });
  await select(page, "Selector state").selectOption("active");
  await commit(page, "Opacity percentage", "50");
  await stylePanel(page).getByLabel("Preview selector state").uncheck();
  await surface(page).hover();
  await page.mouse.down();
  await expect(surface(page)).toHaveCSS("opacity", "0.5");
  await page.mouse.up();
  await expect(surface(page)).toHaveCSS("opacity", "1");
  await select(page, "Selector state").selectOption("focus");
  await commit(page, "Opacity percentage", "60");
  await page.locator('article [data-node-id="action"]').focus();
  await page.keyboard.press("Tab");
  await expect(surface(page)).toBeFocused();
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  await select(page, "Selector state").selectOption("");
  await select(page, "Query container").selectOption("container");
  await select(page, "Query axis").selectOption("block");
  await commit(page, "Container min (px)", "200");
  await commit(page, "Container max (px)", "220");
  await commit(page, "Opacity percentage", "25");
  for (const height of [199, 200, 201, 219, 220, 221]) {
    await page.locator('article [data-node-id="container"]').evaluate((el, height) => { (el as HTMLElement).style.height = `${height}px`; }, height);
    await expect(surface(page)).toHaveCSS("opacity", height >= 200 && height <= 220 ? "0.25" : "1");
  }
  await page.locator('article [data-node-id="unrelated"]').evaluate(el => { (el as HTMLElement).style.height = "210px"; });
  await expect(surface(page)).toHaveCSS("opacity", "1");
  await page.locator('article [data-node-id="container"]').evaluate(el => { (el as HTMLElement).style.width = "210px"; });
  await expect(surface(page)).toHaveCSS("opacity", "1");
});

test("Tablet focus-visible authoring, real keyboard focus, exact reset, history and reload", async ({ page }) => {
  await open(page);
  const before = await stored(page);
  await select(page, "Breakpoint target").selectOption("tablet");
  await expect(stylePanel(page).getByLabel("Breakpoint range")).toHaveText("510–768 px (inclusive)");
  await select(page, "Selector state").selectOption("focus-visible");
  await expect(stylePanel(page).getByRole("group", { name: "Style scope" })).toContainText("TabletFocus visible");
  expect(await stored(page)).toEqual(before);
  await commit(page, "Outline width", "4px");
  await expect(surface(page)).toHaveCSS("outline-width", "4px");
  await expect(stylePanel(page).getByRole("group", { name: "Outline width", exact: true })).toContainText("Tablet · focus-visible");
  await select(page, "Cascade").selectOption("inherited");
  await expect(field(page, "Outline width")).toHaveValue("1px");
  await expect(field(page, "Outline width")).toBeDisabled();
  await expect(surface(page)).toHaveCSS("outline-width", "4px");
  await select(page, "Cascade").selectOption("local");
  await stylePanel(page).getByLabel("Preview selector state").uncheck();
  await expect(surface(page)).toHaveCSS("outline-width", "1px");
  // Reach the authored target through Tab, not programmatic focus on the label.
  await page.locator('article [data-node-id="action"]').focus();
  await page.keyboard.press("Tab");
  await expect(surface(page)).toBeFocused();
  expect(await surface(page).evaluate(el => el.matches(":focus-visible"))).toBe(true);
  await expect(surface(page)).toHaveCSS("outline-width", "4px");
  await page.getByRole("button", { name: "Tablet viewport", exact: true }).click();
  await surface(page).click();
  expect(await surface(page).evaluate(el => el.matches(":focus-visible"))).toBe(false);
  await expect(surface(page)).toHaveCSS("outline-width", "1px");
  const reset = restoreStyle(stylePanel(page), "Outline width");
  await expect(reset).toHaveAccessibleName("Restore Desktop outline width · 1 px");
  await reset.click();
  expect((await stored(page)).nodes.action.rules ?? []).toHaveLength(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  expect((await stored(page)).nodes.action.rules?.[0].styles.outlineWidth).toBe("4px");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  expect((await stored(page)).nodes.action.rules ?? []).toHaveLength(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await layer(page, "action");
  await select(page, "Breakpoint target").selectOption("tablet");
  await select(page, "Selector state").selectOption("focus-visible");
  await expect(surface(page)).toHaveCSS("outline-width", "4px");
  await stylePanel(page).getByRole("button", { name: "Reset override", exact: true }).click();
  await expect(surface(page)).toHaveCSS("outline-width", "1px");
  expect((await stored(page)).nodes.action.styles.base.outlineColor).toBe("rgb(0, 0, 255)");
});

test("container threshold authoring at a constant viewport, inclusive bounds and preference intersections", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", contrast: "no-preference" });
  await open(page);
  await layer(page, "container");
  await commit(page, "Container name", "feature-grid");
  await select(page, "Containment").selectOption("inline-size");
  await layer(page, "action");
  await select(page, "Query container").selectOption("container");
  await commit(page, "Container min (px)", "480");
  await commit(page, "Container max (px)", "520");
  await field(page, "Container max (px)").fill("479");
  await field(page, "Container max (px)").press("Tab");
  await expect(stylePanel(page).getByRole("alert")).toContainText("max must be at least min");
  await commit(page, "Container max (px)", "520");
  await commit(page, "Opacity percentage", "60");
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  await select(page, "Color scheme").selectOption("dark");
  await commit(page, "Opacity percentage", "40");
  await select(page, "Contrast").selectOption("more");
  await commit(page, "Opacity percentage", "20");
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  await page.emulateMedia({ colorScheme: "dark", contrast: "no-preference" });
  await expect(surface(page)).toHaveCSS("opacity", "0.4");
  await page.emulateMedia({ colorScheme: "dark", contrast: "more" });
  await expect(surface(page)).toHaveCSS("opacity", "0.2");
  await page.emulateMedia({ colorScheme: "light", contrast: "more" });
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  // Playwright's convenience API omits "less"; Chromium supports the media feature.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-color-scheme", value: "dark" }, { name: "prefers-contrast", value: "less" },
  ] });
  await select(page, "Contrast").selectOption("less");
  await commit(page, "Opacity percentage", "30");
  await expect(surface(page)).toHaveCSS("opacity", "0.3");
  const artboard = page.locator('[data-style-preview]');
  const viewportWidth = await artboard.evaluate(el => el.clientWidth);
  // Resize only the authored ancestor. Viewport width stays fixed.
  for (const width of [479, 480, 481, 519, 520, 521]) {
    await page.locator('article [data-node-id="container"]').evaluate((el, width) => { (el as HTMLElement).style.width = `${width}px`; }, width);
    await expect(surface(page)).toHaveCSS("opacity", width >= 480 && width <= 520 ? "0.3" : "1");
    expect(await artboard.evaluate(el => el.clientWidth)).toBe(viewportWidth);
  }
  await page.locator('article [data-node-id="container"]').evaluate(el => { (el as HTMLElement).style.width = "480px"; });
  await expect(surface(page)).toHaveCSS("opacity", "0.3");
  await expect(restoreStyle(stylePanel(page), "Opacity")).toHaveAccessibleName(/Restore Desktop.*dark.*opacity.*40%/);
  await stylePanel(page).getByRole("button", { name: "Reset override", exact: true }).click();
  await expect(surface(page)).toHaveCSS("opacity", "0.4");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(surface(page)).toHaveCSS("opacity", "0.3");
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(surface(page)).toHaveCSS("opacity", "0.3");
});

test("breakpoint boundaries, mixed sources and overlapping selector conditions", async ({ page }) => {
  await open(page, doc => {
    doc.nodes.action.styles.base.padding = "10px";
    doc.nodes.action.rules = [
      { breakpoint: "base", when: { state: "hover" }, styles: { opacity: 0.8, paddingLeft: "12px" } },
      { breakpoint: "tablet", when: { state: "hover" }, styles: { opacity: 0.6, paddingTop: "14px" } },
      { breakpoint: "mobile", when: { state: "hover" }, styles: { opacity: 0.4 } },
      { breakpoint: "tablet", when: { state: "hover", colorScheme: "dark" }, styles: { opacity: 0.2 } },
    ];
  });
  await page.emulateMedia({ colorScheme: "light" });
  await select(page, "Selector state").selectOption("hover");
  for (const width of [509, 510, 511, 767, 768, 769]) {
    await page.getByRole("button", { name: /^\d+ px$/ }).click();
    await page.getByRole("spinbutton", { name: "Canvas width" }).fill(String(width));
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(surface(page)).toHaveCSS("opacity", width < 510 ? "0.4" : width <= 768 ? "0.6" : "0.8");
    await expect(select(page, "Breakpoint target")).toHaveValue(width < 510 ? "mobile" : width <= 768 ? "tablet" : "base");
  }
  await select(page, "Breakpoint target").selectOption("tablet");
  const padding = stylePanel(page).getByRole("group", { name: "Inner spacing (padding)", exact: true });
  await expect(padding).toContainText("Mixed sources");
  await expect(padding).toContainText("Padding top · From Tablet · hover");
  await expect(padding).toContainText("Padding left · From Desktop · hover");
  await restoreStyle(stylePanel(page), "Padding top").click();
  await expect(surface(page)).toHaveCSS("padding-top", "10px");
  await expect(surface(page)).toHaveCSS("padding-left", "12px");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(surface(page)).toHaveCSS("opacity", "0.2");
  await select(page, "Color scheme").selectOption("dark");
  await expect(restoreStyle(stylePanel(page), "Opacity")).toHaveAccessibleName(/Tablet.*hover.*0.6/);
  await restoreStyle(stylePanel(page), "Opacity").click();
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  await stylePanel(page).getByLabel("Preview selector state").uncheck();
  await page.mouse.move(0, 0);
  await expect(surface(page)).toHaveCSS("opacity", "1");
  await surface(page).hover();
  await expect(surface(page)).toHaveCSS("opacity", "0.6");
  // Narrow inspector retains all conditions and supports search/navigation.
  const panel = page.locator("#inspector");
  await panel.locator('xpath=preceding-sibling::*[@role="separator"][1]').press("End");
  await expect.poll(() => panel.evaluate(el => el.clientWidth)).toBe(240);
  await stylePanel(page).getByRole("searchbox", { name: "Search styles" }).fill("contrast");
  await stylePanel(page).getByRole("searchbox", { name: "Search styles" }).press("Enter");
  await expect(select(page, "Contrast")).toBeFocused();
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: ".next/responsive-inspector.png" });
});
