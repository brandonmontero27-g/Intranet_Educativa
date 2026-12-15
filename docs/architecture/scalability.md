# Estrategia de escalabilidad — Intranet Educativa

## Frontend (Next.js en Vercel)

### Capacidad actual

- Vercel Serverless Functions: escalado automático a cero, cold start ~200ms
- Edge Network: CDN global con ~300 PoPs
- Recursos estáticos: servidos desde CDN con `immutable` cache

### Escalado horizontal

| Dimensión | Mecanismo | Límite plan gratuito |
|-----------|-----------|---------------------|
| Funciones concurrentes | Auto-scaling Vercel | Sin límite explícito (fair use) |
| Bandwidth | CDN global | 100 GB/mes |
| Build time | Incremental builds | 6000 min/mes |

### Escalado vertical futuro

- Habilitar ISR (Incremental Static Regeneration) para páginas de consulta
- Implementar React Server Components streaming para listas grandes
- Edge Functions para middleware (ya implementado)

## Backend (PostgreSQL en Neon)

### Capacidad actual

- Neon autoscaling: 0.25 → 4 CU (Compute Units) en plan gratuito
- Connection pooling via pgbouncer integrado
- Suspensión automática tras 5 min de inactividad

### Escalado horizontal

| Dimensión | Mecanismo | Límite plan gratuito |
|-----------|-----------|---------------------|
| Compute | Autoscaling 0.25-4 CU | 190 hrs activas/mes |
| Storage | Automático | 0.5 GB |
| Conexiones | pgbouncer pooling | 100 conexiones pool |
| Read replicas | No disponible en free | — |

### Optimizaciones implementadas

- Índices en columnas de búsqueda frecuente (documentNumber, email)
- Índices parciales (ParentStudentLink: status activos)
- Paginación en todas las consultas de lista
- Connection string pooled para la aplicación
- Connection directa solo para migraciones

### Escalado vertical futuro

- **Plan Launch ($19/mes)**: read replicas, 10 GB storage, branching
- **Particionamiento de auditoría**: por año para tablas > 1M registros
- **Materializar vistas**: para dashboards con agregaciones
- **Archivado**: audit_logs antiguos a almacenamiento frío

## Volúmenes estimados

| Entidad | Demo | Producción real (est.) |
|---------|------|----------------------|
| Instituciones | 1 | 1 |
| Estudiantes | 500 | 500-2000 |
| Docentes | 50 | 50-200 |
| Apoderados | 100 | 200-1000 |
| Registros de auditoría/año | 10,000 | 50,000-200,000 |

## Punto de saturación estimado

Con la configuración actual (Neon Free + Vercel Hobby):

- **Usuarios concurrentes**: ~50 (limitado por cold starts y compute de Neon)
- **Registros de auditoría**: ~500K antes de necesitar particionamiento
- **Storage**: ~0.5 GB antes de necesitar plan pago

Para una institución educativa típica (500-2000 estudiantes), el plan
gratuito es suficiente para operación normal. El escalado a plan pago
solo es necesario si se requieren read replicas o almacenamiento > 0.5 GB.
