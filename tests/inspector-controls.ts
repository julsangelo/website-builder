import type { Locator, Page } from "@playwright/test";

export const stylePanel = (page: Page) => page.getByRole("tabpanel", { name: "Style" });

export function restoreStyle(panel: Page | Locator, name: string) {
  return panel.getByRole("group", { name, exact: true }).getByRole("button", { name: /^Restore / });
}

export async function openAdvanced(page: Page, title = "Layout & size") {
  const section = stylePanel(page).getByRole("button", { name: title, exact: true }).locator("xpath=ancestor::section[1]");
  const details = section.locator("details");
  if (await details.getAttribute("open") === null) await details.locator("summary").click();
}

export async function scrollPastHeading(button: Locator) {
  await button.evaluate((el) => {
    const section = el.closest("section")!;
    const viewport = el.closest('[data-slot="scroll-area-viewport"]')!;
    viewport.scrollTop += section.getBoundingClientRect().top - viewport.getBoundingClientRect().top + 96;
  });
}
