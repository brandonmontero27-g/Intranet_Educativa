# API Contracts Overview

**Feature**: 001-fundamentos-intranet | **Date**: 2026-11-28

## Architecture

La aplicación usa Next.js App Router con **Server Actions** como mecanismo
principal de mutación y **Server Components** para lectura. Las API routes
(`/api/...`) se reservan para endpoints que requieran acceso externo o
integración futura.

### Patrones de comunicación

| Operación | Mecanismo | Notas |
|-----------|-----------|-------|
| Lectura (listas, detalles) | Server Components | Fetch directo en servidor; sin API intermedia |
| Mutación (crear, editar, eliminar) | Server Actions | Formularios tipados con Zod; revalidación automática |
| Autenticación | Server Actions + API routes | Login/logout como actions; sesión via cookies |
| Webhook/integración | API routes (`/api/...`) | Para callbacks de email (delivery status) |

### Convenciones

- **Validación**: Zod schema en cada Server Action; error tipado si falla.
- **Autorización**: Cada action/component verifica sesión + permisos contextuales
  antes de ejecutar lógica de negocio. La ocultación de elementos de UI
  (botones, menús) es una mejora de UX, no un mecanismo de autorización.
- **Errores**: Respuestas estructuradas `{ success: boolean, data?, error? }`.
- **Auditoría**: Operaciones sensibles invocan `audit.log()` dentro de la transacción del servicio.

### Patrón de protección obligatorio

Todas las Server Actions protegidas usan el wrapper `protectedAction`
(definido en `src/lib/actions/protected.ts`):

```text
protectedAction(action, permission, context?) → wrappedAction

  1. getSession() → si no hay sesión válida → { success: false, error: 'UNAUTHORIZED' }
  2. Zod.parse(input) → si falla → { success: false, error: 'VALIDATION_ERROR', details }
  3. canPerform(session.userId, permission, context) → si no → { success: false, error: 'FORBIDDEN' }
  4. Invocar moduleService.operation(input, session) — el servicio:
     a. Abre prisma.$transaction(async (tx) => { ... })
     b. Ejecuta la mutación de negocio con tx
     c. Si operación sensible → audit.log({ ..., tx }) dentro de la misma transacción
     d. Commit implícito al retornar; rollback automático si falla cualquier paso
  5. Retornar resultado tipado
```

**Nota**: `protectedAction` orquesta autenticación, validación y autorización. La lógica de negocio y la auditoría se ejecutan dentro del servicio del módulo, no dentro de `protectedAction`. Esto garantiza que la mutación y su registro de auditoría sean atómicos (misma transacción).

**Acciones públicas** (exentas del wrapper): `login`, `activateAccount`,
`resetPassword`, `requestPasswordReset`. Estas verifican sus propias
precondiciones (rate limiting, validez de token) sin requerir sesión.

### Contracts by Domain

Cada contrato documenta las operaciones del módulo, sus inputs, outputs,
validaciones y comportamiento de error. No son endpoints REST estrictos
sino contratos funcionales que las Server Actions implementan.

- [auth.md](auth.md) — Autenticación y sesiones
- [institution.md](institution.md) — Gestión institucional
- [users.md](users.md) — Cuentas de usuario, roles y permisos
- [students.md](students.md) — Expedientes de estudiantes
- [teachers.md](teachers.md) — Docentes, personal y asignaciones
- [parents.md](parents.md) — Padres, vinculaciones
- [audit.md](audit.md) — Consulta de auditoría
