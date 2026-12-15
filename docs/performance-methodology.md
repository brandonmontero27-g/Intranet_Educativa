# Metodología de validación de rendimiento

## Objetivos (NFR-006 y SC-010)

| Métrica       | Umbral   |
| ------------- | -------- |
| Lectura p95   | < 200 ms |
| Escritura p95 | < 500 ms |

## Herramienta

Grafana k6 para pruebas de carga controladas.

## Escenarios

1. **Lectura — lista de estudiantes**: GET /estudiantes con sesión autenticada.
2. **Lectura — detalle de estudiante**: GET /estudiantes/[id] con sesión autenticada.
3. **Lectura — portal de padres**: GET /padres/portal con sesión de padre autenticado.
4. **Escritura — crear perfil de estudiante**: POST Server Action createStudentProfile.
5. **Escritura — solicitar vinculación**: POST Server Action requestLink.
6. **Lectura — consulta de auditoría**: queryAuditLog con filtros.

## Volumen de datos de prueba

- 1 institución, 3 niveles, 14 grados, 28 secciones
- 500 estudiantes distribuidos en secciones
- 50 docentes con asignaciones
- 100 apoderados con vínculos autorizados
- 10,000 registros de auditoría

## Configuración de k6

- 10 usuarios virtuales (VUs) durante 60 segundos para línea base
- 50 VUs durante 120 segundos para prueba de carga
- Rampa: 10s subida, carga sostenida, 10s bajada

## Métricas a recopilar

- http_req_duration (p50, p95, p99)
- http_req_failed (tasa de errores)
- http_reqs (throughput)
- iteration_duration

## Línea base

La línea base se establece con la configuración de desarrollo local (PostgreSQL local, Node.js single-process). Los umbrales de producción deben revalidarse contra Supabase PostgreSQL + Vercel serverless.

## Criterios de aceptación

- p95 de lectura < 200 ms
- p95 de escritura < 500 ms
- Tasa de errores < 1%
- Sin degradación lineal bajo carga sostenida

## Notas

- Las pruebas de rendimiento no deben ejecutarse contra la base de datos de producción
- Los datos de prueba se generan mediante seed específico para rendimiento
- Los resultados se documentan con fecha, configuración y métricas exactas
