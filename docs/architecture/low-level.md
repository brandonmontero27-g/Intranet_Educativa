# Arquitectura de bajo nivel — Intranet Educativa

## Stack tecnológico

| Capa          | Tecnología                 | Versión      |
| ------------- | -------------------------- | ------------ |
| Runtime       | Node.js                    | 22 LTS       |
| Framework     | Next.js (App Router)       | 15.x         |
| Lenguaje      | TypeScript                 | 5.x (strict) |
| ORM           | Prisma                     | 6.x          |
| Base de datos | PostgreSQL                 | 16           |
| Hashing       | @node-rs/argon2            | 2.x          |
| Email         | Resend SDK                 | 4.x          |
| UI            | shadcn/ui + @base-ui/react | —            |
| CSS           | Tailwind CSS               | 4.x          |
| Testing unit  | Vitest                     | 3.x          |
| Testing E2E   | Playwright                 | 1.x          |
| Testing perf  | Grafana k6                 | 0.56         |

## Modelo de datos (Mermaid)

```mermaid
erDiagram
    Institution ||--o{ EducationLevel : tiene
    EducationLevel ||--o{ Grade : tiene
    Grade ||--o{ Section : tiene

    Person ||--o{ StudentProfile : tiene
    Person ||--o{ TeacherProfile : tiene
    Person ||--o{ StaffProfile : tiene
    Person ||--o{ ParentProfile : tiene
    Person ||--o| UserAccount : tiene

    UserAccount ||--o{ UserRole : asigna
    UserRole }o--|| Role : referencia
    Role ||--o{ RolePermission : otorga
    RolePermission }o--|| Permission : referencia
    UserAccount ||--o{ Session : mantiene

    StudentProfile }o--|| Grade : inscrito
    StudentProfile }o--|| Section : asignado
    TeacherProfile ||--o{ TeacherGradeAssignment : imparte
    TeacherGradeAssignment }o--|| Grade : referencia

    ParentProfile ||--o{ ParentStudentLink : vincula
    ParentStudentLink }o--|| StudentProfile : referencia

    AcademicPeriod ||--o{ Subperiod : divide
    AuditLog }o--|| UserAccount : registra
```

**Nota**: 26 modelos y 10 enums definidos en `prisma/schema.prisma` (600 líneas).
1 migración aplicada.

## Estructura de directorios

```
src/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Layout público (login, activación)
│   │   ├── login/
│   │   ├── activar-cuenta/
│   │   └── recuperar-acceso/
│   ├── (dashboard)/              # Layout protegido (sidebar + header)
│   │   ├── dashboard/
│   │   ├── estudiantes/
│   │   ├── docentes/
│   │   ├── padres/
│   │   ├── periodos/
│   │   ├── usuarios/
│   │   ├── roles/
│   │   └── auditoria/
│   ├── api/
│   │   └── init/                 # POST: inicialización institucional
│   └── globals.css
├── components/
│   ├── layout/                   # Sidebar, Header
│   └── ui/                       # shadcn/ui components
├── lib/
│   ├── db/                       # Prisma client singleton
│   ├── email/                    # Adapter, retry job, worker
│   ├── security/                 # Token encryption (AES-256-GCM)
│   └── auth/                     # Session management, protectedAction
├── modules/
│   ├── auth/                     # Login, password reset, initialization
│   ├── identity/                 # Person, profiles CRUD
│   ├── students/                 # Student profiles, associations
│   ├── teachers/                 # Teacher profiles, assignments
│   ├── parents/                  # Parent profiles, links, portal
│   ├── institution/              # Institution, levels, grades, sections
│   ├── periods/                  # Academic periods, subperiods
│   ├── authorization/            # Roles, permissions, canPerform
│   └── audit/                    # Audit logging, query service
├── middleware.ts                  # Auth gate + security headers
└── prisma/
    ├── schema.prisma
    └── migrations/

tests/
├── unit/                         # Vitest: servicios aislados
├── integration/                  # Vitest: PostgreSQL real (puerto 5433)
├── e2e/                          # Playwright: browser automation
└── performance/                  # k6: carga y línea base

scripts/
├── setup-db-roles.ts             # Roles PostgreSQL restringidos
└── seed.ts                       # Datos iniciales de demostración
```

## Patrones clave

### protectedAction

```typescript
protectedAction(schema, permission, handler);
// 1. Valida sesión activa
// 2. Valida input con Zod schema
// 3. Ejecuta canPerform(session, permission, context)
// 4. Ejecuta handler en transacción si es necesario
// 5. Retorna ActionResult<T>
```

### ActionResult<T>

```typescript
type ActionResult<T> =
  { success: true; data: T } | { success: false; error: string };
```

### Auditoría transaccional

```typescript
await db.$transaction(async (tx) => {
  const result = await tx.entity.update({ ... });
  await logAudit({
    tx,
    userId,
    operation: "entity.update",
    entityType: "Entity",
    entityId: result.id,
    beforeValue: previous,
    afterValue: result,
  });
  return result;
});
```

### Máquina de estados ParentStudentLink

```
requested → under_review → authorized ──→ revoked
                        └→ rejected
```

Índice parcial: `UNIQUE(parent_id, student_id) WHERE status NOT IN ('rejected', 'revoked')`

## Seguridad

| Medida        | Implementación                               |
| ------------- | -------------------------------------------- |
| Autenticación | Cookie HttpOnly + Secure, Argon2id           |
| Autorización  | canPerform contextual + profile status gate  |
| CSRF          | Server Actions (POST implícito)              |
| XSS           | React escaping + CSP headers                 |
| Cache         | no-store para respuestas autenticadas        |
| HSTS          | Strict-Transport-Security: max-age=31536000  |
| Frame         | X-Frame-Options: DENY                        |
| Audit         | Inmutable, transaccional, trigger PostgreSQL |
