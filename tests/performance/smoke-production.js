// Smoke test for production: public pages only, no authentication,
// no data mutation. Uses shared-iterations executor to guarantee
// a strict upper bound on total requests (18 iterations × 8 = 144).
//
// Usage:
//   k6 run --env BASE_URL=https://intranet.sistemainstitucioneducativa.stream smoke-production.js

import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL;

if (!BASE_URL) {
  throw new Error("BASE_URL environment variable is required.");
}

if (!BASE_URL.startsWith("https://")) {
  throw new Error("Production smoke test requires HTTPS.");
}

const errorRate = new Rate("errors");
const readDuration = new Trend("read_duration", true);
const redirectDuration = new Trend("redirect_duration", true);
const rateLimitHits = new Counter("rate_limit_429");

export const options = {
  scenarios: {
    smoke: {
      executor: "shared-iterations",
      vus: 3,
      iterations: 18,
      maxDuration: "60s",
    },
  },
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  thresholds: {
    http_req_duration: [
      { threshold: "p(95)<1500" },
      { threshold: "p(99)<3000", abortOnFail: true, delayAbortEval: "20s" },
    ],
    read_duration: [{ threshold: "p(95)<1000" }],
    redirect_duration: [{ threshold: "p(95)<1000" }],
    errors: [
      { threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "5s" },
    ],
    rate_limit_429: [
      { threshold: "count<1", abortOnFail: true, delayAbortEval: "0s" },
    ],
  },
  noConnectionReuse: false,
  userAgent: "k6-smoke-test/1.0",
};

export default function () {
  const loginRes = http.get(`${BASE_URL}/login`, {
    tags: { name: "login_page" },
    redirects: 0,
  });
  readDuration.add(loginRes.timings.duration);
  check(loginRes, {
    "login page returns 200": (r) => r.status === 200,
    "login page has content": (r) => r.body && r.body.length > 100,
  });
  errorRate.add(loginRes.status >= 500 ? 1 : 0);
  if (loginRes.status === 429) rateLimitHits.add(1);

  sleep(1);

  const recoveryRes = http.get(`${BASE_URL}/recuperar-acceso`, {
    tags: { name: "recovery_page" },
    redirects: 0,
  });
  readDuration.add(recoveryRes.timings.duration);
  check(recoveryRes, {
    "recovery page returns 200": (r) => r.status === 200,
  });
  errorRate.add(recoveryRes.status >= 500 ? 1 : 0);
  if (recoveryRes.status === 429) rateLimitHits.add(1);

  sleep(1);

  const protectedRoutes = [
    "/dashboard",
    "/estudiantes",
    "/docentes",
    "/padres",
    "/periodos",
    "/auditoria",
  ];

  for (const route of protectedRoutes) {
    const res = http.get(`${BASE_URL}${route}`, {
      tags: { name: `redirect_${route.slice(1)}` },
      redirects: 0,
    });
    redirectDuration.add(res.timings.duration);
    const locationHeader = res.headers["Location"] || "";
    check(res, {
      [`${route} redirects (307 or 302)`]: (r) =>
        r.status === 307 || r.status === 302,
      [`${route} redirects to /login`]: () => locationHeader.includes("/login"),
    });
    errorRate.add(res.status >= 500 ? 1 : 0);
    if (res.status === 429) rateLimitHits.add(1);

    sleep(0.5);
  }

  sleep(1);
}
