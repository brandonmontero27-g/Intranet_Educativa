// Authenticated read baseline: measures server response time for
// authenticated pages with real DB queries via session cookie injection.
//
// Prerequisites:
//   1. Start Next.js with test DB: DATABASE_URL=postgresql://postgres:postgres@localhost:5433/intranet_educativa_test
//   2. Seed a test user and session in the test DB (see docs/architecture/deployment.md)
//   3. Pass the raw session token via SESSION_TOKEN env var
//
// Usage:
//   k6 run --env SESSION_TOKEN=<token> authenticated-baseline.js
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
  throw new Error("Authenticated tests must NOT run against production.");
}

const errorRate = new Rate("errors");
const authReadDuration = new Trend("auth_read_duration", true);

export const options = {
  scenarios: {
    authenticated_reads: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 10 },
        { duration: "60s", target: 10 },
        { duration: "10s", target: 0 },
      ],
    },
  },
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  thresholds: {
    http_req_duration: [
      { threshold: "p(95)<500" },
      { threshold: "p(99)<1000" },
    ],
    auth_read_duration: [{ threshold: "p(95)<200" }],
    errors: [
      { threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "10s" },
    ],
  },
};

export function setup() {
  const jar = http.cookieJar();
  jar.set(BASE_URL, "session_token", SESSION_TOKEN);

  const verifyRes = http.get(`${BASE_URL}/dashboard`, {
    redirects: 0,
  });

  const isAuthenticated = verifyRes.status === 200;
  console.log(
    `Session verification: status=${verifyRes.status}, authenticated=${isAuthenticated}`
  );

  if (!isAuthenticated) {
    console.error(
      "Session token is not valid — page returned " + verifyRes.status
    );
  }

  return { authenticated: isAuthenticated };
}

export default function () {
  const jar = http.cookieJar();
  jar.set(BASE_URL, "session_token", SESSION_TOKEN);

  const authenticatedRoutes = [
    { path: "/dashboard", name: "dashboard" },
    { path: "/estudiantes", name: "students_list" },
    { path: "/docentes", name: "teachers_list" },
    { path: "/padres", name: "parents_list" },
    { path: "/periodos", name: "periods_list" },
    { path: "/auditoria", name: "audit_log" },
  ];

  for (const route of authenticatedRoutes) {
    const res = http.get(`${BASE_URL}${route.path}`, {
      tags: { name: route.name },
      redirects: 0,
    });

    authReadDuration.add(res.timings.duration);

    const isOk = res.status === 200;
    const isRedirect = res.status === 307 || res.status === 302;

    check(res, {
      [`${route.name} responds (200 or redirect)`]: () => isOk || isRedirect,
    });

    if (isOk) {
      check(res, {
        [`${route.name} has content`]: (r) => r.body && r.body.length > 100,
      });
    }

    errorRate.add(res.status >= 500 ? 1 : 0);

    sleep(0.3);
  }

  sleep(0.5);
}
