/**
 * Write operation performance measurement using Playwright.
 *
 * This test provides complementary evidence for NFR-006 write operations
 * (p95 < 500ms). It measures single-user browser-based interaction time,
 * NOT concurrent load. For concurrent write testing, a k6-compatible
 * authentication mechanism would be required.
 *
 * Runs against test DB on port 5433 via Playwright's webServer config.
 */
import { test, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import { randomUUID } from "crypto";

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const INIT_SECRET = process.env.INIT_SECRET ?? "";
const ADMIN_EMAIL = "perf-admin@test.local";
const ADMIN_PASSWORD = "PerfSecure@Pass1";
const MEASUREMENT_COUNT = 30;

let prisma: PrismaClient;
let institutionId: string;
let personIds: string[] = [];

interface TimingResult {
  operation: string;
  uiMs: number;
  iteration: number;
}

const results: TimingResult[] = [];

function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

function reportStats(operation: string, timings: number[]) {
  const sorted = [...timings].sort((a, b) => a - b);
  const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  const med = percentile(sorted, 50);
  const p90 = percentile(sorted, 90);
  const p95 = percentile(sorted, 95);
  const p99 = percentile(sorted, 99);
  const max = sorted[sorted.length - 1]!;
  const min = sorted[0]!;
  const errors = timings.filter((t) => t < 0).length;

  console.log(`\n=== ${operation} (n=${sorted.length}) ===`);
  console.log(`  avg:    ${avg.toFixed(1)} ms`);
  console.log(`  min:    ${min.toFixed(1)} ms`);
  console.log(`  med:    ${med.toFixed(1)} ms`);
  console.log(`  p90:    ${p90.toFixed(1)} ms`);
  console.log(`  p95:    ${p95.toFixed(1)} ms`);
  console.log(`  p99:    ${p99.toFixed(1)} ms`);
  console.log(`  max:    ${max.toFixed(1)} ms`);
  console.log(`  errors: ${errors}/${timings.length}`);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  if (!TEST_DB_URL) {
    throw new Error("DATABASE_URL_TEST not set — cannot run write perf tests");
  }

  const urlObj = new URL(TEST_DB_URL);
  expect(Number(urlObj.port)).toBe(5433);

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
  const studentTimings = results
    .filter((r) => r.operation === "create_student" && r.uiMs > 0)
    .map((r) => r.uiMs);
  const gradeTimings = results
    .filter((r) => r.operation === "create_grade" && r.uiMs > 0)
    .map((r) => r.uiMs);

  if (studentTimings.length > 0) reportStats("Create Student", studentTimings);
  if (gradeTimings.length > 0) reportStats("Create Grade", gradeTimings);

  console.log("\n=== RAW RESULTS (JSON) ===");
  console.log(JSON.stringify(results));

  await prisma?.$disconnect();
});

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test("1. Initialize system", async ({ page }) => {
  await page.goto("/inicializar");
  await expect(
    page.getByRole("heading", { name: /Inicializar sistema/ })
  ).toBeVisible();

  await page.locator("#initSecret").fill(INIT_SECRET);
  await page.getByLabel("Nombres").fill("Admin");
  await page.getByLabel("Apellidos").fill("Perf");
  await page.getByLabel("Tipo de documento").click();
  await page.getByRole("option", { name: /DNI/i }).click();
  await page.getByLabel("Número de documento").fill("70000001");
  await page.getByLabel("Fecha de nacimiento").fill("1990-01-15");
  await page.getByLabel("Correo electrónico").fill(ADMIN_EMAIL);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: /Inicializar sistema/ }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
});

test("2. Register institution", async ({ page }) => {
  await loginAs(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/institucion");

  await expect(
    page.getByRole("heading", { name: /Registrar institución/ })
  ).toBeVisible();

  await page
    .getByLabel("Nombre de la institución")
    .fill("IE Perf Test School");
  await page.getByLabel("Código modular").fill("9000001");
  await page.getByLabel("Dirección").fill("Av. Perf 100");
  await page.getByLabel("Teléfonos").fill("999000001");
  await page.getByLabel("Correo electrónico").fill("perf@test.edu.pe");

  await page.getByRole("button", { name: /Registrar institución/ }).click();
  await expect(page.getByText("IE Perf Test School")).toBeVisible({
    timeout: 10000,
  });

  const institution = await prisma.institution.findFirst({
    where: { modularCode: "9000001" },
  });
  expect(institution).not.toBeNull();
  institutionId = institution!.id;
});

test("3. Enable education level and warmup", async ({ page }) => {
  await loginAs(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/institucion");
  await expect(page.getByText("IE Perf Test School")).toBeVisible({
    timeout: 10000,
  });

  const primariaSwitch = page.getByRole("switch", {
    name: /Habilitar Primaria/i,
  });
  await primariaSwitch.click();
  await expect(page.getByText(/Nivel "Primaria" habilitado/)).toBeVisible({
    timeout: 10000,
  });
});

test("4. Measure grade creation (30 iterations)", async ({ page }) => {
  await loginAs(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/institucion");
  await expect(page.getByText("IE Perf Test School")).toBeVisible({
    timeout: 10000,
  });

  const gradeInput = page.getByPlaceholder(/Nombre del grado/).first();
  const addGradeBtn = page
    .getByRole("button", { name: /Agregar grado/ })
    .first();

  for (let i = 1; i <= MEASUREMENT_COUNT; i++) {
    const gradeName = `Grado ${i}`;
    await gradeInput.fill(gradeName);

    const start = Date.now();
    await addGradeBtn.click();
    await expect(
      page.getByText(new RegExp(`Grado "${gradeName}" creado`))
    ).toBeVisible({ timeout: 10000 });
    const elapsed = Date.now() - start;

    results.push({ operation: "create_grade", uiMs: elapsed, iteration: i });

    await page.waitForTimeout(200);
  }
});

test("5. Seed person records for student creation", async () => {
  personIds = [];
  for (let i = 1; i <= MEASUREMENT_COUNT + 5; i++) {
    const id = randomUUID();
    await prisma.person.create({
      data: {
        id,
        institutionId,
        firstNames: `Estudiante${i}`,
        lastNames: `Perf${i}`,
        documentType: "dni",
        documentNumber: `8${String(i).padStart(7, "0")}`,
        birthDate: new Date("2010-06-15"),
      },
    });
    personIds.push(id);
  }
});

test("6. Measure student creation (30 iterations)", async ({ page }) => {
  await loginAs(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto("/estudiantes");
  await page.waitForLoadState("networkidle");

  for (let i = 0; i < MEASUREMENT_COUNT; i++) {
    const registerBtn = page.getByRole("button", {
      name: /Registrar estudiante/,
    });
    await registerBtn.click();

    const form = page.locator("form").filter({ hasText: "ID de persona" });
    await expect(form).toBeVisible({ timeout: 5000 });

    await form.locator('input[name="personId"]').fill(personIds[i]!);
    await form
      .locator('input[name="emergencyContactName"]')
      .fill(`Contacto${i}`);
    await form
      .locator('input[name="emergencyContactRelation"]')
      .fill("Padre");
    await form
      .locator('input[name="emergencyContactPhone"]')
      .fill(`99900${String(i).padStart(4, "0")}`);

    const submitBtn = form.getByRole("button", { name: /Registrar/ });

    const start = Date.now();
    await submitBtn.click();
    await expect(page.getByText(/Estudiante registrado\. Código:/)).toBeVisible(
      { timeout: 10000 }
    );
    const elapsed = Date.now() - start;

    results.push({
      operation: "create_student",
      uiMs: elapsed,
      iteration: i + 1,
    });

    await page.waitForTimeout(300);
  }

  const studentCount = await prisma.studentProfile.count();
  expect(studentCount).toBeGreaterThanOrEqual(MEASUREMENT_COUNT);
});
