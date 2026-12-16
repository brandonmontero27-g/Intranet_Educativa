# Validación de rendimiento — Intranet Educativa

## Metodología

Herramientas utilizadas:

- **k6 v0.56.0**: pruebas de carga HTTP contra páginas públicas y autenticadas.
- **Playwright 1.52**: medición de operaciones de escritura via Server Actions
  desde el navegador. Evidencia complementaria de rendimiento de usuario único;
  no sustituye una prueba de carga concurrente con k6.

### Entorno de ejecución

| Componente      | Especificación                                  |
| --------------- | ----------------------------------------------- |
| CPU             | AMD Ryzen 7 8845HS, 8 cores / 16 threads        |
| RAM             | 15.3 GB                                         |
| OS              | Windows 11 Pro 10.0.26300                       |
| PostgreSQL test | Docker container, puerto 5433                   |
| Next.js         | Production build (k6) / Dev server (Playwright) |
| BD de test      | `intranet_educativa_test` en localhost:5433     |

### Volumen de datos

Las pruebas se ejecutaron con una base de datos de test que contiene:

- Seed: 8 roles, 33 permisos, asignaciones role-permission.
- Fase k6 autenticada: 1 institución, 1 persona, 1 cuenta activa, 1 sesión.
- Fase Playwright: 1 institución, 1 nivel educativo, 30 grados, 35 personas,
  30 perfiles de estudiante.

Este volumen es reducido comparado con una institución en operación. Las métricas
de lectura no reflejan el comportamiento con tablas pobladas; los resultados son
una línea base, no una proyección de rendimiento en producción con datos reales.

## Resultados k6

### Fase 1 — Páginas públicas, local (10 VUs, 80s)

Script: `local-baseline.js` — GET a páginas públicas y redirecciones de middleware.

**Nota**: ejecutado contra la BD de desarrollo (puerto 5432), no la BD de test.
Dado que las páginas públicas y redirecciones no ejecutan queries a la BD,
los resultados no se invalidan, pero el entorno difiere del resto de las fases.

| Métrica           | avg    | med    | p(90)  | p(95)  | p(99)  | max     |
| ----------------- | ------ | ------ | ------ | ------ | ------ | ------- |
| read_duration     | 2.69ms | 2.26ms | 3.57ms | 4.16ms | 8.72ms | 69.75ms |
| http_req_duration | 2.69ms | 2.26ms | 3.57ms | 4.16ms | 8.72ms | 69.75ms |

Requests totales: 2,448. Checks: 100%. Errores: 0%. Todos los thresholds pasaron.

**Nota**: el conteo de 2,448 requests proviene del reporte generado durante la
sesión de validación. Los logs originales de k6 no fueron conservados.

### Fase 2 — Smoke test producción (3 VUs, Vercel Hobby)

Script: `smoke-production.js` — GET a páginas públicas y redirecciones, HTTPS.

Executor: `shared-iterations` (18 iteraciones × 8 requests = 144 max).

**Estado**: la prueba fue interrumpida por `abortOnFail` a los 22 segundos.
Los thresholds de latencia fueron cruzados. Muestra reducida: 13 requests.

| Métrica                  | avg     | med     | p(90)   | p(95)    | p(99)    | max      |
| ------------------------ | ------- | ------- | ------- | -------- | -------- | -------- |
| http_req_duration        | 2,000ms | 1,470ms | 2,820ms | 4,740ms  | 7,010ms  | 7,580ms  |
| http_req_waiting         | 930ms   | 679ms   | 1,620ms | 1,700ms  | 1,750ms  | 1,760ms  |
| http_req_tls_handshaking | 1,500ms | 0ms     | 6,270ms | 8,770ms  | 10,290ms | 10,680ms |
| http_req_blocked         | 1,990ms | 0ms     | 8,210ms | 10,930ms | 12,740ms | 13,190ms |

Checks: 23/23 (100%). Errores: 0%. Rate limits (429): 0.

**Observaciones**:

- `http_req_waiting` (Time To First Byte) incluye latencia de red + procesamiento
  del servidor + cola del pooler; no equivale exclusivamente a tiempo de CPU del servidor.
- `http_req_duration` mide desde el envío del primer byte del request hasta la
  recepción del último byte de la respuesta. No incluye `http_req_blocked` (tiempo
  en cola esperando conexión) ni `http_req_tls_handshaking` (negociación TLS).
- La muestra de 13 solicitudes es insuficiente para percentiles estadísticamente
  confiables. Los valores reportados son indicativos, no definitivos.
- Los posibles factores contribuyentes a la latencia elevada incluyen: cold starts
  de Vercel serverless, negociación TLS por conexiones nuevas, y latencia de red
  entre el cliente (Lima, Perú) y el servidor (US East / iad1). No se dispone de
  evidencia adicional para cuantificar la contribución individual de cada factor.

### Fase 3a — Reads autenticados, local (10 VUs, 80s)

Script: `authenticated-baseline.js` — GET a páginas autenticadas con session cookie
inyectada. Next.js production build contra BD de test (puerto 5433).

| Métrica            | avg     | med     | p(90)   | p(95)   | p(99)   | max     |
| ------------------ | ------- | ------- | ------- | ------- | ------- | ------- |
| auth_read_duration | 35.86ms | 29.27ms | 48.37ms | 58.43ms | 71.13ms | 2,110ms |
| http_req_waiting   | 33.81ms | 27.54ms | 44.64ms | 54.59ms | 67.48ms | 2,110ms |

Requests: 1,687. Iteraciones: 281. Checks: 2,248/2,248. Errores: 0%.
Todos los thresholds pasaron.

### Fase 3b — Reads autenticados bajo carga, local (50 VUs, 140s)

Script: `authenticated-load.js` — misma configuración que Fase 3a con 50 VUs
concurrentes durante 120 segundos de meseta.

| Métrica          | avg      | med      | p(90)    | p(95)    | p(99)    | max     |
| ---------------- | -------- | -------- | -------- | -------- | -------- | ------- |
| read_duration    | 180.88ms | 162.19ms | 326.51ms | 380.78ms | 633.61ms | 2,360ms |
| http_req_waiting | 159.63ms | 140.87ms | 290.67ms | 340.35ms | 577.57ms | 2,340ms |

Requests: 10,201. Iteraciones: 1,700. Throughput: ~72 req/s.
Checks: 10,200/10,200. Errores: 0%.

El threshold `read_duration p(95)<200` fue cruzado (380.78ms).
El threshold `http_req_duration p(95)<500` pasó (380.76ms).

## Resultados Playwright (operaciones de escritura)

Script: `write-operations.spec.ts` — Server Actions ejecutadas via formularios
del navegador. Next.js dev server contra BD de test (puerto 5433).

**Nota**: estas mediciones representan el tiempo completo de interacción UI
(desde clic en el botón de envío hasta visualización de confirmación), no el
tiempo aislado del Server Action. Incluyen rendering del navegador, hidratación
de React, y revalidación de la página. Playwright mide un solo usuario
concurrente; los resultados no son extrapolables a escenarios de carga.

### Registro de estudiantes (n=30)

| avg     | min   | med   | p(90) | p(95) | p(99) | max   | errores |
| ------- | ----- | ----- | ----- | ----- | ----- | ----- | ------- |
| 187.5ms | 153ms | 188ms | 213ms | 223ms | 259ms | 272ms | 0/30    |

### Creación de grados (n=30)

| avg     | min   | med   | p(90) | p(95) | p(99) | max   | errores |
| ------- | ----- | ----- | ----- | ----- | ----- | ----- | ------- |
| 220.4ms | 146ms | 203ms | 305ms | 322ms | 466ms | 521ms | 0/30    |

### Verificación de persistencia

- 30 perfiles de estudiante verificados en la BD (`studentProfile.count >= 30`).
- Cada creación de grado verificada por confirmación visible en la UI.
- 0 errores en 60 operaciones de escritura.

## Evaluación NFR-006 / T116

| Criterio          | Umbral  | Resultado medido               | Condiciones                                      | Veredicto   |
| ----------------- | ------- | ------------------------------ | ------------------------------------------------ | ----------- |
| Reads p(95)       | < 200ms | 58.43ms                        | 10 VUs, local, BD vacía                          | ✓ Cumple    |
| Reads p(95)       | < 200ms | 380.78ms                       | 50 VUs, local, BD vacía                          | ✗ No cumple |
| Writes p(95)      | < 500ms | 223ms (estudiantes)            | 1 usuario, Playwright, dev server                | ✓ Cumple    |
| Writes p(95)      | < 500ms | 322ms (grados)                 | 1 usuario, Playwright, dev server                | ✓ Cumple    |
| Producción reads  | < 200ms | No evaluado bajo autenticación | Smoke test interrumpido, solo público            | Pendiente   |
| Producción writes | < 500ms | No evaluado                    | No se autorizaron pruebas de carga en producción | Pendiente   |

### Conclusión T116

**Parcialmente cumplida**. Las operaciones de lectura cumplen el umbral p(95) < 200ms
a 10 VUs en entorno local con una BD esencialmente vacía. Las operaciones de escritura
cumplen p(95) < 500ms medidas con Playwright (usuario único, sin concurrencia).

**No validado**:

- Rendimiento de lectura bajo carga (50 VUs cruza el umbral).
- Rendimiento en producción con datos reales y latencia de red.
- Escrituras bajo concurrencia (Server Actions requieren navegador).
- Rendimiento con volumen de datos representativo de una institución en operación.

## Reproducibilidad

### Requisitos

- k6 v0.56.0+
- Docker con contenedores `intranet-educativa-db-test` (puerto 5433)
- Node.js, npm, Next.js build disponible

### Comandos k6

```bash
# Fase 1: Páginas públicas (requiere next start en puerto 3000)
k6 run tests/performance/local-baseline.js

# Fase 3a: Reads autenticados (10 VUs)
# Prerequisito: crear sesión de prueba en la BD de test
#   node -e "const c=require('crypto'); const t=c.randomBytes(32).toString('hex'); const h=c.createHash('sha256').update(t).digest('hex'); console.log('TOKEN='+t); console.log('HASH='+h)"
#   docker exec -i intranet-educativa-db-test psql -U postgres -d intranet_educativa_test -c "INSERT INTO institutions ..."
#   (ver script SQL completo en tests/performance/README o historial de sesión)
#
# Iniciar Next.js con BD de test:
#   DATABASE_URL=postgresql://postgres:postgres@localhost:5433/intranet_educativa_test next start -p 3000
k6 run --env SESSION_TOKEN=<token> tests/performance/authenticated-baseline.js

# Fase 3b: Reads autenticados bajo carga (50 VUs)
k6 run --env SESSION_TOKEN=<token> tests/performance/authenticated-load.js

# Fase 2: Smoke producción
k6 run --env BASE_URL=https://intranet.sistemainstitucioneducativa.stream tests/performance/smoke-production.js
```

### Comandos Playwright

```bash
# Operaciones de escritura
DATABASE_URL_TEST=postgresql://postgres:postgres@localhost:5433/intranet_educativa_test \
  npx playwright test --config playwright.perf.config.ts
```

## Limitaciones

1. **Entorno local ≠ producción**: los resultados locales no son evidencia de
   rendimiento en producción ni de escalamiento horizontal real.
2. **BD vacía**: todas las pruebas utilizaron una BD con datos mínimos de seed.
   El rendimiento con miles de registros puede diferir.
3. **Escrituras sin concurrencia**: Playwright mide un solo usuario. No se
   evaluó el comportamiento de escrituras concurrentes.
4. **Producción con muestra reducida**: el smoke test recopiló solo 13 requests
   antes de la interrupción automática por thresholds cruzados.
5. **Cold starts de Vercel**: los tiempos de producción incluyen cold starts
   inherentes al plan Hobby (serverless).
6. **Dev server en Playwright**: las mediciones de escritura usaron `next dev`,
   no production build, lo cual puede afectar los tiempos.

## Recomendaciones

1. **Volumen de datos**: repetir las pruebas con una BD que contenga al menos
   100 estudiantes, 20 docentes y 50 registros de auditoría para obtener
   métricas más representativas.
2. **Cold start**: evaluar Vercel Fluid Compute o edge-compatible frameworks
   si el cold start de producción es inaceptable.
3. **Escrituras bajo carga**: si se implementa un API REST para autenticación
   en el futuro, utilizar k6 para medir escrituras concurrentes.
4. **Monitoreo**: implementar observabilidad (Vercel Analytics o similar) para
   medir rendimiento real de usuarios en producción.
5. **Producción con carga real**: tras poblar la BD de producción con datos
   institucionales, realizar un smoke test autenticado.
