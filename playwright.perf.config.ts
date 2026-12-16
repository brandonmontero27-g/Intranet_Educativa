import { defineConfig, devices } from "@playwright/test";
import { readFileSync } from "fs";
import { resolve } from "path";

function loadEnv(): Record<string, string> {
  try {
    const content = readFileSync(resolve(__dirname, ".env"), "utf-8");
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

const fileEnv = loadEnv();
for (const [key, val] of Object.entries(fileEnv)) {
  if (!process.env[key]) {
    process.env[key] = val;
  }
}

const E2E_PORT = 3001;
const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./tests/performance",
  testMatch: /\.spec\.ts$/,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: 120000,
  use: {
    baseURL: E2E_BASE_URL,
    trace: "off",
  },
  projects: [
    {
      name: "perf",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npx next dev --port ${E2E_PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: true,
    env: {
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? "",
      DIRECT_URL: process.env.DATABASE_URL_TEST ?? "",
    },
  },
});
