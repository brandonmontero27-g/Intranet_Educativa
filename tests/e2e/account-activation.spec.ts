import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import { createHash, randomBytes } from "crypto";

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
let prisma: PrismaClient;

function generateTestToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(raw).digest("hex");
  return { raw, hash };
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  if (!TEST_DB_URL) {
    throw new Error("DATABASE_URL_TEST not set");
  }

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

test.describe("Account activation flow", () => {
  test("activation page renders without token", async ({ page }) => {
    await page.goto("/activar-cuenta");

    await expect(
      page.getByRole("heading", { name: /Activar cuenta/i })
    ).toBeVisible();

    await expect(
      page.getByText(/Token de activación no proporcionado/i)
    ).toBeVisible();
  });

  test("activation page renders form with token", async ({ page }) => {
    await page.goto("/activar-cuenta?token=test-token");

    await expect(
      page.getByRole("heading", { name: /Activar cuenta/i })
    ).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(page.locator("#confirmPassword")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Activar cuenta/i })
    ).toBeVisible();
  });

  test("shows error on invalid token submission", async ({ page }) => {
    await page.goto("/activar-cuenta?token=invalid-token-value");

    await page.locator("#password").fill("SecureP@ss1");
    await page.locator("#confirmPassword").fill("SecureP@ss1");
    await page.getByRole("button", { name: /Activar cuenta/i }).click();

    await expect(page.getByText(/no es válido|ya fue utilizado/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test("shows password mismatch error", async ({ page }) => {
    await page.goto("/activar-cuenta?token=some-token");

    await page.locator("#password").fill("SecureP@ss1");
    await page.locator("#confirmPassword").fill("DifferentP@ss1");
    await page.getByRole("button", { name: /Activar cuenta/i }).click();

    await expect(page.getByText(/Las contraseñas no coinciden/i)).toBeVisible();
  });

  test("full activation: set password → activate → login", async ({ page }) => {
    const person = await prisma.person.create({
      data: {
        firstNames: "E2E",
        lastNames: "Activation",
        documentType: "dni",
        documentNumber: `E2E${Date.now()}`.slice(-8),
        birthDate: new Date("2000-01-01"),
      },
    });

    const token = generateTestToken();
    await prisma.userAccount.create({
      data: {
        personId: person.id,
        email: `e2e-activate-${Date.now()}@example.com`,
        status: "pending_activation",
        activationTokenHash: token.hash,
        activationExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    });

    const account = await prisma.userAccount.findFirst({
      where: { personId: person.id },
    });

    await page.goto(`/activar-cuenta?token=${token.raw}`);

    await expect(page.locator("#password")).toBeVisible();
    await page.locator("#password").fill("NewSecure@Pass1");
    await page.locator("#confirmPassword").fill("NewSecure@Pass1");
    await page.getByRole("button", { name: /Activar cuenta/i }).click();

    await expect(
      page.getByText(/Su cuenta ha sido activada exitosamente/i)
    ).toBeVisible({ timeout: 15000 });

    const activated = await prisma.userAccount.findUnique({
      where: { id: account!.id },
    });
    expect(activated!.status).toBe("active");
    expect(activated!.activationTokenHash).toBeNull();

    await page.getByRole("button", { name: /Iniciar sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 5000 });

    await page.getByLabel("Correo electrónico").fill(account!.email);
    await page.getByLabel("Contraseña").fill("NewSecure@Pass1");
    await page.getByRole("button", { name: /Iniciar sesión/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });
});
