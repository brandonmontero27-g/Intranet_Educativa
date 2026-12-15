import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const EXPECTED_DB_NAME = "intranet_educativa_test";
const EXPECTED_DB_PORT = 5433;

let prisma: PrismaClient;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  if (!TEST_DB_URL) {
    throw new Error("DATABASE_URL_TEST not set");
  }

  const urlObj = new URL(TEST_DB_URL);
  expect(urlObj.hostname).toBe("localhost");
  expect(Number(urlObj.port)).toBe(EXPECTED_DB_PORT);
  expect(urlObj.pathname.replace("/", "")).toBe(EXPECTED_DB_NAME);

  prisma = new PrismaClient({ datasourceUrl: TEST_DB_URL });

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL, DIRECT_URL: TEST_DB_URL },
    stdio: "pipe",
  });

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

const INIT_SECRET = process.env.INIT_SECRET ?? "";
const TEST_EMAIL = "e2e-periodos@test.local";
const TEST_PASSWORD = "E2eSecure@Pass1";

async function initAndLogin(page: import("@playwright/test").Page) {
  await page.goto("/inicializar");
  await page.waitForLoadState("networkidle");

  const needsInit = page.url().includes("/inicializar");

  if (needsInit) {
    await page.locator("#initSecret").fill(INIT_SECRET);
    await page.getByLabel("Nombres").fill("Admin");
    await page.getByLabel("Apellidos").fill("Periodos");
    await page.getByLabel("Tipo de documento").click();
    await page.getByRole("option", { name: /DNI/i }).click();
    await page.getByLabel("Número de documento").fill("70000099");
    await page.getByLabel("Fecha de nacimiento").fill("1990-01-01");
    await page.getByLabel("Correo electrónico").fill(TEST_EMAIL);
    await page.getByLabel("Contraseña").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: /Inicializar sistema/ }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  }

  if (!page.url().includes("/login")) {
    await page.goto("/login");
  }
  await page.getByLabel("Correo electrónico").fill(TEST_EMAIL);
  await page.getByLabel("Contraseña").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

  const institution = await prisma.institution.findFirst();
  if (!institution) {
    await page.goto("/institucion");
    await page.getByLabel("Nombre de la institución").fill("IE Periodos Test");
    await page.getByLabel("Dirección").fill("Jr. E2E 456");
    await page.getByLabel("Teléfonos").fill("987654321");
    await page.getByLabel("Correo electrónico").fill("ie@e2e.com");
    await page.getByRole("button", { name: /Registrar/ }).click();
    await page.waitForTimeout(2000);
  }
}

test.describe("Academic Periods E2E", () => {
  test("1. Navigate to periods page", async ({ page }) => {
    await initAndLogin(page);
    await page.goto("/periodos");
    await expect(
      page.getByRole("heading", { name: /Periodos académicos/ })
    ).toBeVisible();
    await expect(
      page.getByText("No hay periodos académicos registrados")
    ).toBeVisible();
  });

  test("2. Create a period", async ({ page }) => {
    await initAndLogin(page);
    await page.goto("/periodos");
    await page.getByRole("button", { name: /Nuevo periodo/ }).click();
    await page.getByLabel("Nombre").fill("2027");
    await page.getByLabel("Fecha de inicio").fill("2027-03-01");
    await page.getByLabel("Fecha de fin").fill("2027-12-20");
    await page.getByRole("button", { name: /Crear periodo/ }).click();
    await page.waitForTimeout(2000);
    await expect(page.getByText("2027", { exact: true })).toBeVisible();
    await expect(page.getByText("Planificado")).toBeVisible();
  });

  test("3. Activate the period", async ({ page }) => {
    await initAndLogin(page);
    await page.goto("/periodos");
    await page.getByRole("button", { name: /Activar/ }).click();
    await page.getByRole("button", { name: /Confirmar/ }).click();
    await page.waitForTimeout(2000);
    await expect(page.getByText("Activo")).toBeVisible();
  });

  test("4. Navigate to period detail and add sub-period", async ({ page }) => {
    await initAndLogin(page);
    await page.goto("/periodos");
    await page
      .getByRole("button", { name: /Ver detalle/ })
      .first()
      .click();
    await page.waitForTimeout(2000);

    await page.getByRole("button", { name: /Agregar subperiodo/ }).click();
    await page.getByLabel("Nombre").fill("I Bimestre");
    await page.getByLabel("Orden").fill("1");
    await page.getByLabel("Fecha de inicio").fill("2027-03-01");
    await page.getByLabel("Fecha de fin").fill("2027-05-15");
    await page.getByRole("button", { name: /Crear subperiodo/ }).click();
    await page.waitForTimeout(2000);
    await expect(page.getByText("I Bimestre")).toBeVisible();
  });

  test("5. Close the period", async ({ page }) => {
    await initAndLogin(page);
    await page.goto("/periodos");
    await page.getByRole("button", { name: /Cerrar periodo/ }).click();
    await page.getByRole("button", { name: /Confirmar/ }).click();
    await page.waitForTimeout(2000);
    await expect(page.getByText("Cerrado", { exact: true })).toBeVisible();
  });

  test("6. Unauthorized access redirects to dashboard", async ({ page }) => {
    await page.goto("/periodos");
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });
});
