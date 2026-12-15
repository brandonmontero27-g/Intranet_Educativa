import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
let prisma: PrismaClient;

test.beforeAll(async () => {
  if (!TEST_DB_URL) {
    throw new Error("DATABASE_URL_TEST not set");
  }

  prisma = new PrismaClient({ datasourceUrl: TEST_DB_URL });

  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
  `;
  if (tables.length > 0) {
    const names = tables.map((t) => `"${t.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} CASCADE`);
  }

  execSync("npx prisma db seed", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL, DIRECT_URL: TEST_DB_URL },
    stdio: "pipe",
  });
});

test.afterAll(async () => {
  await prisma?.$disconnect();
});

test.describe("/inicializar page", () => {
  test("renders the initialization form without authentication", async ({
    page,
  }) => {
    await page.goto("/inicializar");

    await expect(page).not.toHaveURL(/\/login/);

    await expect(
      page.getByRole("heading", { name: /Inicializar sistema/ })
    ).toBeVisible();

    await expect(
      page.getByText(/Configure el primer superadministrador/)
    ).toBeVisible();
  });

  test("form has all required fields with correct labels", async ({ page }) => {
    await page.goto("/inicializar");

    await expect(page.getByLabel("Secreto")).toBeVisible();
    await expect(page.getByLabel("Nombres")).toBeVisible();
    await expect(page.getByLabel("Apellidos")).toBeVisible();
    await expect(page.getByLabel("Tipo de documento")).toBeVisible();
    await expect(page.getByLabel("Número de documento")).toBeVisible();
    await expect(page.getByLabel("Fecha de nacimiento")).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();

    await expect(
      page.getByRole("button", { name: /Inicializar sistema/ })
    ).toBeVisible();
  });

  test("password hint text is visible", async ({ page }) => {
    await page.goto("/inicializar");

    await expect(page.getByText(/Mínimo 8 caracteres/)).toBeVisible();
  });

  test("sensitive fields use correct input types", async ({ page }) => {
    await page.goto("/inicializar");

    const secretInput = page.locator("#initSecret");
    await expect(secretInput).toHaveAttribute("type", "password");
    await expect(secretInput).toHaveAttribute("autocomplete", "off");

    const passwordInput = page.locator("#password");
    await expect(passwordInput).toHaveAttribute("type", "password");

    const emailInput = page.locator("#email");
    await expect(emailInput).toHaveAttribute("type", "email");

    const birthDateInput = page.locator("#birthDate");
    await expect(birthDateInput).toHaveAttribute("type", "date");
  });

  test("unauthenticated access to /institucion redirects to /login", async ({
    page,
  }) => {
    await page.goto("/institucion");
    await expect(page).toHaveURL(/\/login/);
  });
});
