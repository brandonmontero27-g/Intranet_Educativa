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
