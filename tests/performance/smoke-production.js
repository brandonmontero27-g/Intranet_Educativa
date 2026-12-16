// Smoke test for production: public pages only, no authentication,
// no data mutation, conservative load (3 VUs, 30s).
//
// Usage:
//   k6 run --env BASE_URL=https://intranet.sistemainstitucioneducativa.stream smoke-production.js

import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL;

if (!BASE_URL) {
  throw new Error("BASE_URL environment variable is required.");
}

const errorRate = new Rate("errors");
const readDuration = new Trend("read_duration", true);
const redirectDuration = new Trend("redirect_duration", true);

export const options = {
  scenarios: {
    smoke: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "5s", target: 3 },
        { duration: "20s", target: 3 },
        { duration: "5s", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<1500", "p(99)<3000"],
    read_duration: ["p(95)<1000"],
    redirect_duration: ["p(95)<1000"],
    errors: ["rate<0.05"],
  },
  noConnectionReuse: false,
  userAgent: "k6-smoke-test/1.0",
};

export default function () {
  // Public page: login (server-rendered, no DB query)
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

  sleep(1);

  // Public page: password recovery (server-rendered, no DB query)
  const recoveryRes = http.get(`${BASE_URL}/recuperar-acceso`, {
    tags: { name: "recovery_page" },
    redirects: 0,
  });
  readDuration.add(recoveryRes.timings.duration);
  check(recoveryRes, {
    "recovery page returns 200": (r) => r.status === 200,
  });
  errorRate.add(recoveryRes.status >= 500 ? 1 : 0);

  sleep(1);

  // Protected routes: expect redirect to /login (middleware, no DB query)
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

    sleep(0.5);
  }

  sleep(1);
}
