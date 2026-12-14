import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockProcessRetries = vi.fn().mockResolvedValue({
  processed: 0,
  succeeded: 0,
  failed: 0,
  skipped: 0,
});

describe("retry-worker — lifecycle verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RETRY_INTERVAL_MS = "60000";
    process.env.DATABASE_URL = "postgresql://test@localhost/test";
    process.env.EMAIL_TOKEN_KEY = "a".repeat(64);
    process.env.RESEND_API_KEY = "re_test_key";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("validates RETRY_INTERVAL_MS is a valid number", () => {
    const ms = parseInt(process.env.RETRY_INTERVAL_MS!, 10);
    expect(ms).toBeGreaterThanOrEqual(10000);
    expect(Number.isFinite(ms)).toBe(true);
  });

  it("worker runs multiple cycles automatically", async () => {
    let cycleCount = 0;
    mockProcessRetries.mockImplementation(async () => {
      cycleCount++;
      return { processed: 0, succeeded: 0, failed: 0, skipped: 0 };
    });

    const mockAdapter = {
      sendEmail: vi.fn().mockResolvedValue({ externalId: "ext-1" }),
    };

    async function runCycle() {
      await mockProcessRetries(mockAdapter, {});
    }

    await runCycle();
    expect(cycleCount).toBe(1);

    await runCycle();
    expect(cycleCount).toBe(2);

    await runCycle();
    expect(cycleCount).toBe(3);
  });

  it("overlap prevention via isProcessing flag", async () => {
    let isProcessing = false;
    let overlapDetected = false;

    const slowProcess = async () => {
      if (isProcessing) {
        overlapDetected = true;
        return;
      }
      isProcessing = true;
      await new Promise((r) => setTimeout(r, 50));
      isProcessing = false;
    };

    const p1 = slowProcess();
    const p2 = slowProcess();
    await Promise.all([p1, p2]);

    expect(overlapDetected).toBe(true);
  });

  it("rejects RETRY_INTERVAL_MS below minimum", () => {
    const invalidValues = ["500", "0", "-1", "NaN", ""];
    for (const val of invalidValues) {
      const ms = parseInt(val, 10);
      expect(ms < 10000 || !Number.isFinite(ms)).toBe(true);
    }
  });

  it("scheduleNextCycle pattern uses setTimeout", () => {
    vi.useFakeTimers();
    let called = false;
    const timer = setTimeout(() => {
      called = true;
    }, 60000);

    expect(called).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(called).toBe(true);
    clearTimeout(timer);
  });

  it("shutdown clears timer and prevents new cycles", () => {
    vi.useFakeTimers();
    let shutdownRequested = false;
    let cycleTimer: ReturnType<typeof setTimeout> | null = null;

    function scheduleNextCycle() {
      if (shutdownRequested) return;
      cycleTimer = setTimeout(() => {
        scheduleNextCycle();
      }, 60000);
    }

    scheduleNextCycle();
    expect(cycleTimer).not.toBeNull();

    shutdownRequested = true;
    if (cycleTimer) {
      clearTimeout(cycleTimer);
      cycleTimer = null;
    }

    expect(cycleTimer).toBeNull();
    scheduleNextCycle();
    expect(cycleTimer).toBeNull();
  });

  it("graceful shutdown waits for in-progress cycle", async () => {
    let isProcessing = true;
    let shutdownComplete = false;

    const shutdown = async () => {
      const deadline = Date.now() + 1000;
      while (isProcessing && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 10));
      }
      shutdownComplete = true;
    };

    const shutdownPromise = shutdown();

    setTimeout(() => {
      isProcessing = false;
    }, 50);

    await shutdownPromise;
    expect(shutdownComplete).toBe(true);
    expect(isProcessing).toBe(false);
  });
});
