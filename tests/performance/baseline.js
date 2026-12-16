// NOTE: This script references a POST /api/auth/login endpoint that
// does not exist in the current implementation. Authentication uses
// Next.js Server Actions (see src/app/(auth)/login/actions.ts).
// Use authenticated-baseline.js with session cookie injection instead.
//
// Guard: refuses to run against production URLs.

import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

if (
  BASE_URL.includes("vercel.app") ||
  BASE_URL.includes("sistemainstitucioneducativa")
) {
  throw new Error(
    "Authenticated load tests must not run against production. Use local-baseline.js or smoke-production.js instead."
  );
}

const errorRate = new Rate("errors");
const loginDuration = new Trend("login_duration", true);
const readDuration = new Trend("read_duration", true);

export const options = {
  scenarios: {
    baseline: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 10 },
        { duration: "60s", target: 10 },
        { duration: "10s", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<200"],
    read_duration: ["p(95)<200"],
    errors: ["rate<0.01"],
  },
};

function getSessionCookie() {
  if (!__ENV.TEST_EMAIL || !__ENV.TEST_PASSWORD) {
    throw new Error(
      "TEST_EMAIL and TEST_PASSWORD environment variables are required."
    );
  }

  const loginPayload = JSON.stringify({
    email: __ENV.TEST_EMAIL,
    password: __ENV.TEST_PASSWORD,
  });

  const loginRes = http.post(`${BASE_URL}/api/auth/login`, loginPayload, {
    headers: { "Content-Type": "application/json" },
  });

  loginDuration.add(loginRes.timings.duration);

  if (loginRes.status !== 200) {
    errorRate.add(1);
    return null;
  }

  errorRate.add(0);
  return loginRes.cookies;
}

export function setup() {
  const cookies = getSessionCookie();
  if (!cookies) {
    console.error("Login failed during setup — verify credentials and BASE_URL");
  }
  return { cookies };
}

export default function (data) {
  const jar = http.cookieJar();

  if (data.cookies && data.cookies["session_token"]) {
    const cookie = data.cookies["session_token"][0];
    jar.set(BASE_URL, "session_token", cookie.value);
  }

  // Scenario 1: Dashboard (read)
  const dashRes = http.get(`${BASE_URL}/dashboard`, {
    tags: { name: "dashboard" },
  });
  readDuration.add(dashRes.timings.duration);
  check(dashRes, {
    "dashboard status 200 or redirect": (r) => r.status === 200 || r.status === 302,
  });
  errorRate.add(dashRes.status >= 500 ? 1 : 0);

  sleep(0.5);

  // Scenario 2: Students list (read)
  const studentsRes = http.get(`${BASE_URL}/estudiantes`, {
    tags: { name: "students_list" },
  });
  readDuration.add(studentsRes.timings.duration);
  check(studentsRes, {
    "students status ok": (r) => r.status === 200 || r.status === 302,
  });
  errorRate.add(studentsRes.status >= 500 ? 1 : 0);

  sleep(0.5);

  // Scenario 3: Audit log (read)
  const auditRes = http.get(`${BASE_URL}/auditoria`, {
    tags: { name: "audit_log" },
  });
  readDuration.add(auditRes.timings.duration);
  check(auditRes, {
    "audit status ok": (r) => r.status === 200 || r.status === 302,
  });
  errorRate.add(auditRes.status >= 500 ? 1 : 0);

  sleep(1);
}
