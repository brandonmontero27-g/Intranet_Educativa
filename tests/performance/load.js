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
const readDuration = new Trend("read_duration", true);
const writeDuration = new Trend("write_duration", true);

export const options = {
  scenarios: {
    load_test: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 50 },
        { duration: "120s", target: 50 },
        { duration: "10s", target: 0 },
      ],
    },
  },
  thresholds: {
    read_duration: ["p(95)<200"],
    write_duration: ["p(95)<500"],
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

  if (loginRes.status !== 200) {
    console.error(`Login failed: ${loginRes.status}`);
    return null;
  }

  return loginRes.cookies;
}

export function setup() {
  const cookies = getSessionCookie();
  return { cookies };
}

export default function (data) {
  const jar = http.cookieJar();

  if (data.cookies && data.cookies["session_token"]) {
    const cookie = data.cookies["session_token"][0];
    jar.set(BASE_URL, "session_token", cookie.value);
  }

  // Read: Dashboard
  const dashRes = http.get(`${BASE_URL}/dashboard`, {
    tags: { name: "dashboard" },
  });
  readDuration.add(dashRes.timings.duration);
  errorRate.add(dashRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Read: Students
  const studentsRes = http.get(`${BASE_URL}/estudiantes`, {
    tags: { name: "students_list" },
  });
  readDuration.add(studentsRes.timings.duration);
  errorRate.add(studentsRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Read: Teachers
  const teachersRes = http.get(`${BASE_URL}/docentes`, {
    tags: { name: "teachers_list" },
  });
  readDuration.add(teachersRes.timings.duration);
  errorRate.add(teachersRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Read: Parents
  const parentsRes = http.get(`${BASE_URL}/padres`, {
    tags: { name: "parents_list" },
  });
  readDuration.add(parentsRes.timings.duration);
  errorRate.add(parentsRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Read: Audit
  const auditRes = http.get(`${BASE_URL}/auditoria`, {
    tags: { name: "audit_log" },
  });
  readDuration.add(auditRes.timings.duration);
  errorRate.add(auditRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Read: Periods
  const periodsRes = http.get(`${BASE_URL}/periodos`, {
    tags: { name: "periods_list" },
  });
  readDuration.add(periodsRes.timings.duration);
  errorRate.add(periodsRes.status >= 500 ? 1 : 0);

  sleep(1);
}
