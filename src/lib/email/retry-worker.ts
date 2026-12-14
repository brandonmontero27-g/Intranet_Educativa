import { PrismaClient } from "@prisma/client";
import { resolve } from "path";
import { config } from "dotenv";
import { processEmailRetries } from "./retry-job";
import type { EmailAdapter } from "./adapter";
import { ResendAdapter } from "./adapter";

config({ path: resolve(process.cwd(), ".env") });

const RETRY_INTERVAL_MS = parseInt(
  process.env.RETRY_INTERVAL_MS ?? "300000",
  10
);

if (RETRY_INTERVAL_MS < 10000 || !Number.isFinite(RETRY_INTERVAL_MS)) {
  console.error(
    "RETRY_INTERVAL_MS must be a finite number >= 10000 (10 seconds). Got:",
    process.env.RETRY_INTERVAL_MS
  );
  process.exit(1);
}

let shutdownRequested = false;
let cycleTimer: ReturnType<typeof setTimeout> | null = null;
let isProcessing = false;
let prisma: PrismaClient | null = null;

function log(level: "info" | "warn" | "error", message: string): void {
  const ts = new Date().toISOString();
  const fn = level === "error" ? console.error : console.log;
  fn(`[${ts}] [email-retry] [${level}] ${message}`);
}

function validateEnvironment(): void {
  const required = ["DATABASE_URL", "EMAIL_TOKEN_KEY"];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }
}

function createAdapter(): EmailAdapter {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY environment variable is not set");
  }
  return new ResendAdapter(process.env.RESEND_API_KEY);
}

async function runCycle(
  adapter: EmailAdapter,
  db: PrismaClient
): Promise<void> {
  if (isProcessing) {
    log("warn", "Previous cycle still running, skipping");
    return;
  }
  isProcessing = true;
  try {
    const result = await processEmailRetries(adapter, db);
    if (result.processed > 0 || result.skipped > 0) {
      log(
        "info",
        `Cycle complete: ${result.processed} processed, ${result.succeeded} sent, ${result.failed} failed, ${result.skipped} skipped`
      );
    }
  } catch (error) {
    log(
      "error",
      `Cycle error: ${error instanceof Error ? error.message : String(error)}`
    );
  } finally {
    isProcessing = false;
  }
}

function scheduleNextCycle(adapter: EmailAdapter, db: PrismaClient): void {
  if (shutdownRequested) return;
  cycleTimer = setTimeout(async () => {
    await runCycle(adapter, db);
    scheduleNextCycle(adapter, db);
  }, RETRY_INTERVAL_MS);
}

async function shutdown(signal: string): Promise<void> {
  if (shutdownRequested) return;
  shutdownRequested = true;
  log("info", `Received ${signal}, shutting down gracefully...`);

  if (cycleTimer) {
    clearTimeout(cycleTimer);
    cycleTimer = null;
  }

  if (isProcessing) {
    log("info", "Waiting for current cycle to complete...");
    const deadline = Date.now() + 30000;
    while (isProcessing && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 500));
    }
    if (isProcessing) {
      log("warn", "Cycle did not complete within 30s, forcing shutdown");
    }
  }

  if (prisma) {
    await prisma.$disconnect();
    log("info", "Prisma disconnected");
  }

  log("info", "Worker stopped");
  process.exit(0);
}

async function main(): Promise<void> {
  log("info", "Email retry worker starting...");

  validateEnvironment();

  prisma = new PrismaClient();
  await prisma.$connect();
  log("info", "Connected to database");

  const adapter = createAdapter();
  log(
    "info",
    `Worker ready. Interval: ${RETRY_INTERVAL_MS / 1000}s. Press Ctrl+C to stop.`
  );

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await runCycle(adapter, prisma);
  scheduleNextCycle(adapter, prisma);
}

main().catch((error) => {
  log(
    "error",
    `Fatal: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
});
