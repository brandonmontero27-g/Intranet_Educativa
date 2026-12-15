import { test, expect } from "@playwright/test";

test.describe("Quickstart scenarios — navigation and auth gates", () => {
  test("S1: initialization page accessible", async ({ page }) => {
    await page.goto("/inicializar");
    const heading = page.getByRole("heading", {
      name: /Inicializar sistema/,
    });
    await expect(heading).toBeVisible({ timeout: 10000 });
  });

  test("S2: institution page requires auth", async ({ page }) => {
    await page.goto("/institucion");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S3: periods page requires auth", async ({ page }) => {
    await page.goto("/periodos");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S4: users page requires auth", async ({ page }) => {
    await page.goto("/usuarios");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S5: roles page requires auth", async ({ page }) => {
    await page.goto("/roles");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S6: students page requires auth", async ({ page }) => {
    await page.goto("/estudiantes");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S7: teachers page requires auth", async ({ page }) => {
    await page.goto("/docentes");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S8: parent management requires auth", async ({ page }) => {
    await page.goto("/padres");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S8b: parent portal requires auth", async ({ page }) => {
    await page.goto("/padres/portal");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S8c: parent portal student detail requires auth", async ({ page }) => {
    await page.goto("/padres/portal/00000000-0000-0000-0000-000000000000");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S9: dashboard requires auth", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("S10: audit log requires auth", async ({ page }) => {
    await page.goto("/auditoria");
    await expect(page).toHaveURL(/\/login/);
  });

  test("Login page renders correctly", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: /Iniciar sesión/ })
    ).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
  });

  test("Password recovery page accessible without auth", async ({ page }) => {
    await page.goto("/recuperar-acceso");
    await expect(page).toHaveURL(/\/recuperar-acceso/);
  });
});
