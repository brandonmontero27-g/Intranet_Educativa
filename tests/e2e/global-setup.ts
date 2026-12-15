import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import { readFileSync } from "fs";
import { resolve } from "path";

function loadEnvFromFile(): Record<string, string> {
  try {
    const content = readFileSync(resolve(__dirname, "../../.env"), "utf-8");
    const env: Record<string, string> = {};
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
    return env;
  } catch {
    return {};
  }
}

export default async function globalSetup() {
  const fileEnv = loadEnvFromFile();
  const dbUrl = process.env.DATABASE_URL_TEST ?? fileEnv.DATABASE_URL_TEST;
  if (!dbUrl) {
    throw new Error("DATABASE_URL_TEST not set — cannot run E2E global setup");
  }

  const prisma = new PrismaClient({ datasourceUrl: dbUrl });

  try {
    const dbInfo = await prisma.$queryRaw<{ current_database: string }[]>`
      SELECT current_database()
    `;
    if (dbInfo[0]!.current_database !== "intranet_educativa_test") {
      throw new Error(
        `Refusing to truncate non-test DB: ${dbInfo[0]!.current_database}`
      );
    }

    execSync("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: dbUrl, DIRECT_URL: dbUrl },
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
      env: { ...process.env, DATABASE_URL: dbUrl, DIRECT_URL: dbUrl },
      stdio: "pipe",
    });
  } finally {
    await prisma.$disconnect();
  }
}
