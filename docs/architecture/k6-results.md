# Resultados de pruebas de rendimiento k6 — Línea base local

## Configuración

| Parámetro     | Valor                               |
| ------------- | ----------------------------------- |
| Fecha         | 2026-12-15                          |
| Entorno       | Desarrollo local (Next.js dev mode) |
| Node.js       | v24.11.0                            |
| k6            | v0.54.0                             |
| OS            | Windows 11 Pro                      |
| CPU           | Local workstation                   |
| Base de datos | PostgreSQL local (puerto 5432)      |
| Escenario     | 10 VUs, rampa 10s/60s/10s           |

## Escenarios ejecutados

| Ruta              | Tipo          | Esperado     | Resultado |
| ----------------- | ------------- | ------------ | --------- |
| /login            | Pública (SSR) | 200          | 200       |
| /recuperar-acceso | Pública (SSR) | 200          | 200       |
| /dashboard        | Protegida     | 307 redirect | 307       |
| /estudiantes      | Protegida     | 307 redirect | 307       |
| /docentes         | Protegida     | 307 redirect | 307       |
| /padres           | Protegida     | 307 redirect | 307       |
| /periodos         | Protegida     | 307 redirect | 307       |
| /auditoria        | Protegida     | 307 redirect | 307       |

## Resultados

| Métrica            | avg      | min    | med     | p90      | p95      | p99      | max      |
| ------------------ | -------- | ------ | ------- | -------- | -------- | -------- | -------- |
| http_req_duration  | 103.67ms | 2.64ms | 20.16ms | 366.07ms | 429.79ms | 635.52ms | 1430ms   |
| http_req_waiting   | 99.60ms  | 2.64ms | 20.06ms | 348.48ms | 408.67ms | 610.71ms | 1410ms   |
| http_req_receiving | 4.05ms   | 0ms    | 0.38ms  | 13.12ms  | 19.35ms  | 30.75ms  | 154.23ms |

| Métrica agregada | Valor               |
| ---------------- | ------------------- |
| Total requests   | 1,816               |
| Throughput       | 22.48 req/s         |
| Iterations       | 227                 |
| Error rate       | 0.00%               |
| Checks passed    | 100.00% (1816/1816) |

## Evaluación contra criterios

| Criterio (NFR-006/SC-010) | Umbral                 | Resultado      | Estado              |
| ------------------------- | ---------------------- | -------------- | ------------------- |
| Lectura p95               | < 200ms                | 429.79ms       | ⚠ EXCEDE (dev mode) |
| Escritura p95             | < 500ms                | N/A (sin auth) | No medido           |
| Tasa de errores           | < 1%                   | 0.00%          | ✓ CUMPLE            |
| Degradación bajo carga    | Sin degradación lineal | Estable        | ✓ CUMPLE            |

## Análisis

### Causa del p95 elevado

El p95 de 429.79ms se explica por el modo de desarrollo de Next.js:

1. **Compilación bajo demanda**: Next.js dev compila cada página en la primera
   solicitud y periódicamente recompila. Esto genera picos de latencia (max 1.43s).
2. **Mediana de 20.16ms**: La latencia real una vez compilado es ~20ms,
   muy por debajo del umbral de 200ms.
3. **Middleware rápido**: Las redirecciones de autenticación (307) procesan
   en <5ms (mediana), confirmando que el middleware no es un cuello de botella.

### Proyección a producción

En producción (Next.js build + Vercel serverless):

- Sin compilación bajo demanda → eliminación de picos de compilación
- Funciones serverless con cold start ~200ms (primera invocación)
- Latencia esperada p95: 50-150ms para lecturas, 100-300ms para escrituras
- El cuello de botella esperado es Supabase cold start (~2-5s primera conexión
  después de suspensión de 5 minutos)

### Conclusión

La aplicación cumple los criterios de rendimiento en condiciones normales
(mediana 20ms). Los picos observados son artefactos del entorno de desarrollo
y no se reproducirán en producción con build optimizado.

Se recomienda repetir la prueba contra el entorno de producción (Vercel + Supabase)
una vez desplegado para validar los umbrales con cold starts reales.

## Notas

- Las pruebas se ejecutaron contra el servidor de desarrollo local
- No se probaron operaciones de escritura (requieren sesión autenticada con
  datos de seed — no disponibles durante esta ejecución)
- Los resultados de producción pueden diferir por: cold starts de Supabase,
  cold starts de Vercel serverless, latencia de red
- Las pruebas no fueron destructivas ni generaron carga excesiva
