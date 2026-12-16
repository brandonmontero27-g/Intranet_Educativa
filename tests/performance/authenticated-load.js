// Authenticated load test: 50 VUs against local Next.js + test DB.
// Uses session cookie injection. Measures read operation performance
// under concurrency to identify scalability limits.
//
// Prerequisites:
//   1. Start Next.js with test DB: DATABASE_URL=postgresql://postgres:postgres@localhost:5433/intranet_educativa_test
//   2. Seed a test user and session in the test DB (see docs/architecture/deployment.md)
//   3. Pass the raw session token via SESSION_TOKEN env var
//
// Usage:
//   k6 run --env SESSION_TOKEN=<token> authenticated-load.js
//
// Guard: refuses to run against production URLs.

import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const SESSION_TOKEN = __ENV.SESSION_TOKEN;

if (!SESSION_TOKEN) {
  throw new Error("SESSION_TOKEN environment variable is required.");
}

if (
  BASE_URL.includes("vercel.app") ||
  BASE_URL.includes("sistemainstitucioneducativa")
) {
  throw new Error("Load tests must NOT run against production.");
}

const errorRate = new Rate("errors");
const readDuration = new Trend("read_duration", true);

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
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  thresholds: {
    read_duration: [{ threshold: "p(95)<200" }],
    http_req_duration: [{ threshold: "p(95)<500" }],
    errors: [
      { threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "15s" },
    ],
  },
};

export function setup() {
  const jar = http.cookieJar();
  jar.set(BASE_URL, "session_token", SESSION_TOKEN);

  const verifyRes = http.get(`${BASE_URL}/dashboard`, { redirects: 0 });
  console.log(
    `Session verification: status=${verifyRes.status}, authenticated=${verifyRes.status === 200}`
  );
  return { authenticated: verifyRes.status === 200 };
}

export default function () {
  const jar = http.cookieJar();
  jar.set(BASE_URL, "session_token", SESSION_TOKEN);

  const routes = [
    { path: "/dashboard", name: "dashboard" },
    { path: "/estudiantes", name: "students" },
    { path: "/docentes", name: "teachers" },
    { path: "/padres", name: "parents" },
    { path: "/auditoria", name: "audit" },
    { path: "/periodos", name: "periods" },
  ];

  for (const route of routes) {
    const res = http.get(`${BASE_URL}${route.path}`, {
      tags: { name: route.name },
      redirects: 0,
    });

    readDuration.add(res.timings.duration);
    check(res, {
      [`${route.name} ok`]: (r) =>
        r.status === 200 || r.status === 307 || r.status === 302,
    });
    errorRate.add(res.status >= 500 ? 1 : 0);

    sleep(0.3);
  }

  sleep(1);
}
