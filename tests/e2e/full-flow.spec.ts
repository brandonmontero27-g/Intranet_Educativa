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
    throw new Error("DATABASE_URL_TEST not set — cannot run full flow E2E");
  }

  const urlObj = new URL(TEST_DB_URL);
  expect(urlObj.hostname).toBe("localhost");
  expect(Number(urlObj.port)).toBe(EXPECTED_DB_PORT);
  expect(urlObj.pathname.replace("/", "")).toBe(EXPECTED_DB_NAME);

  prisma = new PrismaClient({ datasourceUrl: TEST_DB_URL });

  // Verify DB name via SQL (port is Docker-mapped; inet_server_port returns
  // the container's internal port, so the URL check above is authoritative)
  const dbInfo = await prisma.$queryRaw<
    { current_database: string }[]
  >`SELECT current_database()`;
  expect(dbInfo[0]!.current_database).toBe(EXPECTED_DB_NAME);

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
const TEST_EMAIL = "e2e-superadmin@test.local";
const TEST_PASSWORD = "E2eSecure@Pass1";

async function loginAs(
  page: import("@playwright/test").Page,
  email: string,
  password: string
) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test.describe("Full US1→US2 flow (O04)", () => {
  test("1. Initialize superadmin", async ({ page }) => {
    await page.goto("/inicializar");
    await expect(
      page.getByRole("heading", { name: /Inicializar sistema/ })
    ).toBeVisible();

    await page.locator("#initSecret").fill(INIT_SECRET);
    await page.getByLabel("Nombres").fill("Admin");
    await page.getByLabel("Apellidos").fill("E2E");
    await page.getByLabel("Tipo de documento").click();
    await page.getByRole("option", { name: /DNI/i }).click();
    await page.getByLabel("Número de documento").fill("99887766");
    await page.getByLabel("Fecha de nacimiento").fill("1990-05-15");
    await page.getByLabel("Correo electrónico").fill(TEST_EMAIL);
    await page.getByLabel("Contraseña").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: /Inicializar sistema/ }).click();

    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });

  test("2. Login with superadmin credentials", async ({ page }) => {
    await loginAs(page, TEST_EMAIL, TEST_PASSWORD);
  });

  test("3. Register institution", async ({ page }) => {
    await loginAs(page, TEST_EMAIL, TEST_PASSWORD);
    await page.goto("/institucion");

    await expect(
      page.getByRole("heading", { name: /Registrar institución/ })
    ).toBeVisible();

    await page
      .getByLabel("Nombre de la institución")
      .fill("IE E2E Test School");
    await page.getByLabel("Código modular").fill("1234567");
    await page.getByLabel("Dirección").fill("Av. Test 123, Lima");
    await page.getByLabel("Teléfonos").fill("999888777, 044-123456");
    await page.getByLabel("Correo electrónico").fill("ie-test@test.edu.pe");

    await page.getByRole("button", { name: /Registrar institución/ }).click();

    await expect(page.getByText("IE E2E Test School")).toBeVisible({
      timeout: 10000,
    });
  });

  test("4. Configure education levels", async ({ page }) => {
    await loginAs(page, TEST_EMAIL, TEST_PASSWORD);
    await page.goto("/institucion");

    await expect(page.getByText("IE E2E Test School")).toBeVisible({
      timeout: 10000,
    });

    const inicialSwitch = page.getByRole("switch", {
      name: /Habilitar Inicial/i,
    });
    const primariaSwitch = page.getByRole("switch", {
      name: /Habilitar Primaria/i,
    });

    await inicialSwitch.click();
    await expect(page.getByText(/Nivel "Inicial" habilitado/)).toBeVisible({
      timeout: 10000,
    });

    await primariaSwitch.click();
    await expect(page.getByText(/Nivel "Primaria" habilitado/)).toBeVisible({
      timeout: 10000,
    });
  });

  test("5. Create grades and sections", async ({ page }) => {
    await loginAs(page, TEST_EMAIL, TEST_PASSWORD);
    await page.goto("/institucion");
    await expect(page.getByText("IE E2E Test School")).toBeVisible({
      timeout: 10000,
    });

    const gradeInputs = page.getByPlaceholder(/Nombre del grado/);
    const addGradeBtns = page.getByRole("button", {
      name: /Agregar grado/,
    });

    await gradeInputs.first().fill("3 años");
    await addGradeBtns.first().click();
    await expect(
      page.getByText(/Grado "3 años" creado en Inicial/)
    ).toBeVisible({ timeout: 10000 });

    const gradeButton = page.getByRole("button", { name: /3 años/ }).first();
    await gradeButton.click();

    await expect(page.getByPlaceholder(/Nombre de la sección/)).toBeVisible({
      timeout: 5000,
    });

    await page
      .getByPlaceholder(/Nombre de la sección/)
      .first()
      .fill("A");
    await page
      .getByRole("button", { name: "Agregar", exact: true })
      .first()
      .click();
    await expect(page.getByText(/Sección "A" creada en 3 años/)).toBeVisible({
      timeout: 10000,
    });
  });

  test("6. Logout and verify rejection of subsequent access", async ({
    page,
  }) => {
    await loginAs(page, TEST_EMAIL, TEST_PASSWORD);

    await page.getByRole("button", { name: /Cerrar sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/institucion");
    await expect(page).toHaveURL(/\/login/);
  });

  test("7. Manipulated session cookie is rejected", async ({ page }) => {
    await page.context().addCookies([
      {
        name: "session_token",
        value: "fake-manipulated-token-value-12345",
        domain: "localhost",
        path: "/",
      },
    ]);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("8. No redirect loops on login page", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByRole("heading", { name: /Iniciar sesión/i })
    ).toBeVisible();
  });

  test("9. Password recovery page accessible without auth", async ({
    page,
  }) => {
    await page.goto("/recuperar-acceso");
    await expect(page).not.toHaveURL(/\/login/);
    await expect(
      page.getByRole("heading", { name: /Recuperar contraseña/i })
    ).toBeVisible();
  });
});
