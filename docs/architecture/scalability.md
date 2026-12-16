# Estrategia de escalabilidad — Intranet Educativa

## Clasificación de capacidades

Este documento diferencia tres niveles de escalabilidad:

| Nivel          | Significado                                               |
| -------------- | --------------------------------------------------------- |
| **Demostrado** | Validado con pruebas o métricas en este proyecto          |
| **Diseñado**   | Implementado en el código pero sin prueba de estrés       |
| **Proveedor**  | Capacidad del servicio externo, no validada por el equipo |

## Frontend (Next.js en Vercel)

### Capacidad demostrada

- Smoke test en producción: 13 requests HTTPS antes de interrupción por thresholds.
- Pruebas locales: hasta 50 VUs concurrentes contra production build (10,201
  requests en 140s, ~72 req/s). A 50 VUs, p(95) de lectura excedió 200ms.

### Capacidad diseñada

- Server Components: rendering en servidor sin bundle JS innecesario al cliente.
- Middleware Edge: auth gate y security headers sin cold start de función.
- Estáticos con `immutable` cache: servidos desde CDN sin hit al origin.
- `force-dynamic` en rutas autenticadas: cada request evalúa sesión actual.

### Capacidad del proveedor (Vercel Hobby)

| Dimensión              | Mecanismo           | Límite plan gratuito            |
| ---------------------- | ------------------- | ------------------------------- |
| Funciones concurrentes | Auto-scaling Vercel | Sin límite explícito (fair use) |
| Bandwidth              | CDN global          | 100 GB/mes                      |
| Build time             | Incremental builds  | 6000 min/mes                    |
| Edge Network           | ~300 PoPs globales  | Incluido                        |

**No validado por el equipo**: auto-scaling bajo carga real, cold start promedio
en Hobby, latencia de Edge Network desde Perú.

### Escalado futuro (no implementado)

- ISR (Incremental Static Regeneration) para páginas de consulta.
- React Server Components streaming para listas grandes.

## Backend (PostgreSQL en Supabase)

### Capacidad demostrada

- Pruebas de integración con PostgreSQL real (247 pruebas, puerto 5433).
- Operaciones de escritura: 60 operaciones en Playwright sin errores.
- 10 VUs autenticados: p(95) 58.43ms (BD esencialmente vacía).
- 50 VUs autenticados: p(95) 380.78ms (degradación significativa).

### Capacidad diseñada

- Índices en columnas de búsqueda frecuente (documentNumber, email).
- Índices parciales (ParentStudentLink: status activos).
- Paginación en todas las consultas de lista.
- Connection pooling via Supavisor (session mode).
- Connection directa solo para migraciones (DIRECT_URL).
- Trigger de auditoría inmutable en PostgreSQL.

### Capacidad del proveedor (Supabase Free)

| Dimensión     | Mecanismo             | Límite plan gratuito    |
| ------------- | --------------------- | ----------------------- |
| Compute       | Nano (shared)         | Shared CPU, 0.5 GB RAM  |
| Storage       | Incluido              | 500 MB                  |
| Conexiones    | Supavisor pooling     | 200 conexiones directas |
| Read replicas | No disponible en free | —                       |
| Backups       | Incluido              | 7 días                  |

**No validado por el equipo**: rendimiento con 500+ registros por tabla,
concurrencia real de pooler en producción, tiempo de reactivación tras pausa.

### Escalado futuro (no implementado)

- **Plan Pro ($25/mes)**: 8 GB storage, daily backups, sin pausa automática.
- **Particionamiento de auditoría**: por año para tablas > 1M registros.
- **Vistas materializadas**: para dashboards con agregaciones.
- **Archivado**: audit_logs antiguos a almacenamiento frío.

## Volúmenes estimados

| Entidad                    | Demo   | Producción real (est.) |
| -------------------------- | ------ | ---------------------- |
| Instituciones              | 1      | 1                      |
| Estudiantes                | 500    | 500-2000               |
| Docentes                   | 50     | 50-200                 |
| Apoderados                 | 100    | 200-1000               |
| Registros de auditoría/año | 10,000 | 50,000-200,000         |

## Punto de saturación estimado

Con la configuración actual (Supabase Free + Vercel Hobby):

- **Usuarios concurrentes**: ~50 (demostrado localmente; en producción depende
  de cold starts, latencia de red y compute compartido).
- **Registros de auditoría**: ~500K antes de necesitar particionamiento (estimado
  por tamaño de fila, no validado con carga real).
- **Storage**: ~500 MB antes de necesitar plan pago (límite del proveedor).
- **Pausa automática**: tras 7 días sin actividad (Supabase Free Tier).

Para una institución educativa típica (500-2000 estudiantes), el plan
gratuito es suficiente para operación normal. El escalado a plan pago
solo es necesario si se requiere almacenamiento > 500 MB o se debe
evitar la pausa automática.
