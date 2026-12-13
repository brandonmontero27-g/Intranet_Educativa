import { test, expect } from "@playwright/test";

test("unauthenticated user is redirected from / to /login", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Intranet Educativa/);
  await expect(page).toHaveURL(/\/login/);
});

test("login page renders sign-in heading", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: /Iniciar sesión/ })
  ).toBeVisible();
});

test("unauthenticated access to /dashboard redirects to /login", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await expect(page).toHaveURL(/callbackUrl/);
});
