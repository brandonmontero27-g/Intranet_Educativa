import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

const errorRate = new Rate("errors");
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
    http_req_duration: ["p(95)<500"],
    "read_duration": ["p(95)<200"],
    errors: ["rate<0.05"],
  },
};

export default function () {
  // Public page: login
  const loginRes = http.get(`${BASE_URL}/login`, {
    tags: { name: "login_page" },
    redirects: 0,
  });
  readDuration.add(loginRes.timings.duration);
  check(loginRes, {
    "login status 200": (r) => r.status === 200,
  });
  errorRate.add(loginRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Public page: password recovery
  const recoveryRes = http.get(`${BASE_URL}/recuperar-acceso`, {
    tags: { name: "recovery_page" },
    redirects: 0,
  });
  readDuration.add(recoveryRes.timings.duration);
  check(recoveryRes, {
    "recovery status 200": (r) => r.status === 200,
  });
  errorRate.add(recoveryRes.status >= 500 ? 1 : 0);

  sleep(0.3);

  // Auth-protected pages (expect redirect 307 to /login)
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
    readDuration.add(res.timings.duration);
    check(res, {
      [`${route} redirects unauth`]: (r) => r.status === 307 || r.status === 302,
    });
    errorRate.add(res.status >= 500 ? 1 : 0);

    sleep(0.2);
  }

  sleep(0.5);
}
