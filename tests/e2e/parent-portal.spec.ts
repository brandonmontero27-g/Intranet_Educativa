import { test, expect } from "@playwright/test";

test.describe("Parent Portal pages", () => {
  test("portal page renders correctly", async ({ page }) => {
    await page.goto("/padres/portal");
    // Should redirect to login if not authenticated
    await expect(page).toHaveURL(/\/login/);
  });

  test("padres list page renders correctly", async ({ page }) => {
    await page.goto("/padres");
    // Should redirect to login if not authenticated
    await expect(page).toHaveURL(/\/login/);
  });

  test("vinculos page renders correctly", async ({ page }) => {
    await page.goto("/padres/vinculos");
    // Should redirect to login if not authenticated
    await expect(page).toHaveURL(/\/login/);
  });

  test("portal student detail page redirects without auth", async ({
    page,
  }) => {
    await page.goto("/padres/portal/some-student-id");
    await expect(page).toHaveURL(/\/login/);
  });
});
