import { test, expect } from "@playwright/test";

test("home page loads and shows title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Intranet Educativa/);
});
