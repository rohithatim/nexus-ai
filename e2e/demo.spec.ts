import { test, expect } from "@playwright/test";
test("source navigation and playground", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByText("Revenue grew 50%", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/demo.png" });
  await page.getByTitle("Q4 Sales Review.pdf").click();
  await expect(page.getByText("Growth drivers")).toBeVisible();
  await page.getByRole("button", { name: "Playground" }).click();
  await page.getByRole("textbox").fill("incident");
  await expect(page.getByText(/Operations Handbook/)).toHaveCount(3);
  await page.getByText("Knowledge base", { exact: true }).first().click();
  await page.getByRole("button", { name: "Customer Mix.png" }).click();
  await expect(page.locator(".pie")).toBeVisible();
});
test("mobile question and empty search", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("What drove growth in Q4?").click();
  await expect(page.getByText(/Enterprise expansion accounted/)).toBeVisible();
  await page.getByRole("textbox").fill("zxyabc");
  await page.getByRole("textbox").press("Enter");
  await expect(page.getByText(/No matching evidence/)).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
});
