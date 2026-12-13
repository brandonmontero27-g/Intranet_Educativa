import { test, expect } from "@playwright/test";

test.describe("Login page", () => {
  test("renders the login form", async ({ page }) => {
    await page.goto("/login");

    await expect(
      page.getByRole("heading", { name: /Iniciar sesión/i })
    ).toBeVisible();

    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Iniciar sesión/i })
    ).toBeVisible();
  });

  test("email field has correct type and autocomplete", async ({ page }) => {
    await page.goto("/login");

    const emailInput = page.locator("#email");
    await expect(emailInput).toHaveAttribute("type", "email");
    await expect(emailInput).toHaveAttribute("autocomplete", "email");
  });

  test("password field has correct type and autocomplete", async ({ page }) => {
    await page.goto("/login");

    const passwordInput = page.locator("#password");
    await expect(passwordInput).toHaveAttribute("type", "password");
    await expect(passwordInput).toHaveAttribute(
      "autocomplete",
      "current-password"
    );
  });

  test("shows password recovery link", async ({ page }) => {
    await page.goto("/login");

    const link = page.getByRole("link", { name: /olvidaste tu contraseña/i });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/recuperar-acceso");
  });

  test("shows error on invalid credentials", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("Correo electrónico").fill("wrong@example.com");
    await page.getByLabel("Contraseña").fill("WrongP@ss1");
    await page.getByRole("button", { name: /Iniciar sesión/i }).click();

    await expect(
      page.getByText(/Correo electrónico o contraseña incorrectos/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test("disables submit button while pending", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("Correo electrónico").fill("user@example.com");
    await page.getByLabel("Contraseña").fill("SomeP@ss1");

    const button = page.getByRole("button", { name: /Iniciar sesión/i });
    await button.click();

    await expect(
      page.getByRole("button", { name: /Iniciando sesión/i })
    ).toBeVisible({ timeout: 5000 });
  });

  test("navigates to password recovery page", async ({ page }) => {
    await page.goto("/login");

    await page.getByRole("link", { name: /olvidaste tu contraseña/i }).click();

    await expect(page).toHaveURL(/\/recuperar-acceso/);
  });
});

test.describe("Password recovery request page", () => {
  test("renders the password recovery form", async ({ page }) => {
    await page.goto("/recuperar-acceso");

    await expect(
      page.getByRole("heading", { name: /Recuperar contraseña/i })
    ).toBeVisible();

    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Enviar enlace de recuperación/i })
    ).toBeVisible();
  });

  test("shows back-to-login link", async ({ page }) => {
    await page.goto("/recuperar-acceso");

    const link = page.getByRole("link", {
      name: /Volver a iniciar sesión/i,
    });
    await expect(link).toBeVisible();
  });

  test("shows success message after submitting (regardless of email existence)", async ({
    page,
  }) => {
    await page.goto("/recuperar-acceso");

    await page.getByLabel("Correo electrónico").fill("any@example.com");
    await page
      .getByRole("button", { name: /Enviar enlace de recuperación/i })
      .click();

    await expect(
      page.getByText(/Si existe una cuenta con ese correo/i)
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Password reset page", () => {
  test("shows invalid link message when no token provided", async ({
    page,
  }) => {
    await page.goto("/recuperar-acceso/restablecer");

    await expect(
      page.getByText(/Enlace de recuperación no válido/i)
    ).toBeVisible();
  });

  test("renders reset form when token is present", async ({ page }) => {
    await page.goto("/recuperar-acceso/restablecer?token=test-token");

    await expect(page.getByLabel("Nueva contraseña")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Restablecer contraseña/i })
    ).toBeVisible();
  });

  test("shows password requirements hint", async ({ page }) => {
    await page.goto("/recuperar-acceso/restablecer?token=test-token");

    await expect(page.getByText(/Mínimo 8 caracteres/i)).toBeVisible();
  });

  test("shows error on invalid token submission", async ({ page }) => {
    await page.goto("/recuperar-acceso/restablecer?token=invalid-token");

    await page.getByLabel("Nueva contraseña").fill("NewSecure@Pass1");
    await page.getByRole("button", { name: /Restablecer contraseña/i }).click();

    await expect(
      page.getByText(/no es válido o ya fue utilizado/i)
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Auth route protection", () => {
  test("unauthenticated access to /dashboard redirects to /login", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("login page is accessible without authentication", async ({ page }) => {
    await page.goto("/login");
    await expect(page).not.toHaveURL(/\/dashboard/);
  });

  test("password recovery page is accessible without authentication", async ({
    page,
  }) => {
    await page.goto("/recuperar-acceso");
    await expect(page).not.toHaveURL(/\/login/);
  });
});
