// Spreadsheet view: sortable table of every listing, Excel/CSV/Google Sheets export.
import { test, expect } from "@playwright/test";
import { mock, owner, writeOne, closeEditor, go, watchErrors, noOverflow } from "./helpers.mjs";
import fs from "node:fs";

test.beforeEach(async () => { await mock("/_reset"); });

test("spreadsheet view lists items, sorts, opens a row, and exports a real Excel file", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page, ["p1.jpg", "p2.jpg"]);
  await closeEditor(page);
  await writeOne(page, ["p3.jpg"], false);
  await closeEditor(page);
  await go(page, "vPile");
  await page.click("#tvBtn");
  await expect(page.locator("#tblView")).toBeVisible();
  await expect(page.locator("#tvTable tbody tr[data-id]")).toHaveCount(2);
  await expect(page.locator("#tvSum")).toContainText("2 items");
  expect(await noOverflow(page)).toBe(true);
  await page.screenshot({path: "test-results/sheet-view.png"});
  // sort by Asking, then flip
  await page.click('#tvTable th[data-k="price"]');
  await expect(page.locator('#tvTable th[data-k="price"]')).toHaveAttribute("aria-sort", "descending");
  await page.click('#tvTable th[data-k="price"]');
  await expect(page.locator('#tvTable th[data-k="price"]')).toHaveAttribute("aria-sort", "ascending");
  // filter
  await page.selectOption("#tvGroup", "inv");
  await expect(page.locator("#tvTable tbody tr[data-id]")).toHaveCount(1);
  await page.selectOption("#tvGroup", "all");
  await page.fill("#tvQ", "zzzz-nothing");
  await expect(page.locator("#tvTable .tvnone")).toBeVisible();
  await page.fill("#tvQ", "");
  // Excel export
  const dlP = page.waitForEvent("download");
  await page.click("#tvXlsx");
  const d = await dlP;
  expect(d.suggestedFilename()).toMatch(/^liquidate-listings-.*\.xlsx$/);
  await d.saveAs("test-results/listings.xlsx");
  const buf = fs.readFileSync("test-results/listings.xlsx");
  expect(buf.subarray(0, 2).toString()).toBe("PK");
  // open a row in the editor
  await page.locator("#tvTable tbody tr[data-id]").first().click();
  await expect(page.locator("#tblView")).toBeHidden();
  await expect(page.locator("#editor")).toBeVisible();
  expect(errs).toEqual([]);
});
