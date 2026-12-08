# Implementation Plan: Fundamentos de la Intranet Educativa

**Branch**: `001-fundamentos-intranet` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-fundamentos-intranet/spec.md`

## Summary

Implementar los fundamentos de la Intranet Educativa: gestión institucional
(institución, niveles, grados, secciones, periodos académicos), identidad y
autenticación (modelo Persona → Perfiles → Cuenta), autorización contextual
basada en roles, gestión de expedientes de estudiantes, docentes y personal,
vinculación padre-estudiante verificada, y auditoría inmutable. Arquitectura
monolítica modular con Next.js (App Router), PostgreSQL, y autenticación
propia basada en sesiones seguras.

## Technical Context

**Language/Version**: TypeScript 5.6+ (frontend y backend unificados)

**Primary Dependencies**: Next.js 15 (App Router, Server Components,
Server Actions), React 19, TailwindCSS 4, Prisma ORM 6, Zod (validación),
Resend (correo transaccional)

**Storage**: PostgreSQL 16 (relacional, integridad referencial, transacciones
ACID, soporte JSON para datos flexibles)

**Testing**: Vitest (unitarias), Playwright (E2E), Testing Library (componentes)

**Target Platform**: Web — navegadores modernos (Chrome, Firefox, Safari, Edge).
Servidor desplegable en Linux (Node.js 22 LTS)

**Project Type**: Web application (monolito modular full-stack)

**Performance Goals**: < 200ms p95 para consultas de listas y formularios;
< 500ms p95 para operaciones de escritura con auditoría; < 3s para carga
inicial de página

**Constraints**: < 200ms p95 para operaciones de lectura; concurrencia
de operaciones sobre mismos registros controlada con bloqueo optimista;
conexiones cifradas (HTTPS); sin dependencias de servicios externos
no justificados

**Scale/Scope**: Una institución educativa (~2.000 estudiantes, ~200 docentes
y personal, ~3.000 padres, ~50 usuarios concurrentes). ~25 pantallas/vistas
principales. Preparado para futura multiinstitucionalidad mediante
tenant ID sin implementar multitenancy activo.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Verificación | Estado |
|-----------|-------------|--------|
| I. Arquitectura Modular | Monolito modular con módulos por dominio funcional, alta cohesión, bajo acoplamiento. Sin microservicios. Cada módulo testeable de forma aislada. | ✅ PASS |
| II. Calidad y Mantenibilidad | TypeScript con strict mode, tipado seguro, sin `any`. SOLID, KISS, YAGNI como filtros de diseño. Convenciones definidas en este plan. | ✅ PASS |
| III. Seguridad desde el Diseño | OWASP Top 10; autenticación resistente a fuerza bruta; autorización contextual por mínimo privilegio; validación cliente+servidor; contraseñas con hash+salt; protección CSRF/XSS/IDOR/inyección. | ✅ PASS |
| IV. Privacidad y Protección de Menores | Minimización de datos; acceso por vínculo verificado; datos de menores con protección reforzada; Ley 29733 como referencia; auditoría de accesos a datos sensibles. | ✅ PASS |
| V. Integridad y Consistencia | PostgreSQL con integridad referencial; transacciones ACID; unicidad por tipo+número documento; historial inmutable; bloqueo optimista para concurrencia. | ✅ PASS |
| VI. Escalabilidad y Evolución | Diseño para una institución con tenant ID para futura expansión. Sin multitenancy activo. Módulos extensibles sin reescritura (Open/Closed). Sin complejidad prematura. | ✅ PASS |
| VII. Experiencia de Usuario | Responsive (360px+); WCAG 2.1 AA como referencia; revelación progresiva; mensajes comprensibles; confirmación para acciones destructivas. | ✅ PASS |
| VIII. Pruebas | Unitarias para lógica de negocio; integración entre módulos; E2E para procesos críticos (autenticación, autorización, vinculaciones); pruebas de aislamiento de información. | ✅ PASS |
| IX. Desarrollo por Especificaciones | Spec Kit respetado: Constitution → Specify → Clarify → Plan. ADRs para decisiones tecnológicas relevantes. | ✅ PASS |
| Política de Selección Tecnológica | Tecnologías estables, documentación activa, comunidades sólidas. Justificación técnica documentada en research.md y ADRs. Sin sobreingeniería. | ✅ PASS |

**Gate Result**: PASS — Sin violaciones. No se requiere Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-fundamentos-intranet/
├── plan.md              # This file
├── research.md          # Phase 0: Technology decisions and research
├── data-model.md        # Phase 1: Conceptual data model
├── quickstart.md        # Phase 1: Validation guide
├── contracts/           # Phase 1: API contracts
│   ├── api-overview.md
│   ├── auth.md
│   ├── institution.md
│   ├── users.md
│   ├── students.md
│   ├── teachers.md
│   ├── parents.md
│   └── audit.md
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root)

```text
src/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Auth route group (login, recovery, activation)
│   │   ├── login/
│   │   ├── activar-cuenta/
│   │   └── recuperar-acceso/
│   ├── (dashboard)/              # Authenticated route group
│   │   ├── layout.tsx            # Shared layout with sidebar + role context
│   │   ├── institucion/          # Institutional management pages
│   │   ├── usuarios/             # User/account management pages
│   │   ├── estudiantes/          # Student records pages
│   │   ├── docentes/             # Teacher management pages
│   │   ├── personal/             # Administrative staff pages
│   │   ├── padres/               # Parent portal & management pages
│   │   ├── roles/                # Role assignment pages
│   │   ├── periodos/             # Academic period management
│   │   └── auditoria/            # Audit log viewer
│   ├── api/                      # API routes (if needed beyond Server Actions)
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Landing / redirect
│
├── modules/                      # Domain modules (business logic)
│   ├── institution/              # Institución, niveles, grados, secciones
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── identity/                 # Persona, perfiles, documentos
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── auth/                     # Autenticación, sesiones, recuperación
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── authorization/            # Roles, permisos, contexto
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── students/                 # Expediente, asociación sección, estados
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── teachers/                 # Docentes, personal, asignaciones
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── parents/                  # Padres, vinculaciones, verificación
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── academic-periods/         # Periodos, subperiodos, estados
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   ├── tutoring/                 # Asignación de tutoría
│   │   ├── services/
│   │   ├── validators/
│   │   └── types.ts
│   └── audit/                    # Log de auditoría
│       ├── services/
│       ├── validators/
│       └── types.ts
│
├── lib/                          # Shared infrastructure (sin conocimiento de dominio)
│   ├── db/                       # Prisma client, connection
│   │   ├── client.ts
│   │   └── seed.ts
│   ├── security/                 # Funciones criptográficas y de seguridad
│   │   ├── hash.ts               # hashPassword(), verifyPassword() (argon2id)
│   │   ├── token.ts              # generateToken(), hashToken() (SHA-256)
│   │   └── constant-time.ts      # Comparaciones seguras
│   ├── email/                    # Email adapter (Resend) + retry job
│   │   ├── adapter.ts            # EmailAdapter interface + ResendAdapter
│   │   └── retry-job.ts          # Script de reintentos (cron externo)
│   ├── actions/                  # Wrapper protectedAction para Server Actions
│   │   └── protected.ts          # Verificación de sesión + autorización + auditoría
│   ├── errors/                   # Error types, error handling strategy
│   └── utils/                    # Shared utilities
│
├── components/                   # Shared UI components
│   ├── ui/                       # Base components (shadcn/ui)
│   ├── layout/                   # Layout components (sidebar, header)
│   └── forms/                    # Reusable form components
│
├── prisma/
│   ├── schema.prisma             # Database schema
│   └── migrations/               # Migration files
│
└── types/                        # Shared TypeScript types
    └── index.ts

tests/
├── unit/                         # Unit tests per module
│   ├── institution/
│   ├── identity/
│   ├── auth/
│   ├── authorization/
│   ├── students/
│   ├── teachers/
│   ├── parents/
│   └── audit/
├── integration/                  # Integration tests (DB, cross-module)
│   ├── auth-flow.test.ts
│   ├── student-lifecycle.test.ts
│   ├── parent-link-lifecycle.test.ts
│   └── authorization.test.ts
└── e2e/                          # E2E tests (Playwright)
    ├── auth.spec.ts
    ├── account-activation.spec.ts
    ├── parent-portal.spec.ts
    └── quickstart.spec.ts
```

**Structure Decision**: Web application monolítica full-stack con Next.js App Router.
El código de frontend y backend coexiste en un único proyecto (`src/`), alineado
con el Principio I de la Constitución (monolito modular sin microservicios).
Los módulos de dominio (`src/modules/`) encapsulan lógica de negocio independiente
del framework; las páginas (`src/app/`) orquestan módulos y presentación.
La infraestructura compartida (`src/lib/`) proporciona servicios transversales
(DB, email, seguridad, protección de actions) mediante capas de abstracción.

**Cadena de ejecución** (flujo de una Server Action protegida):
```text
Server Action → protectedAction (sesión + Zod + autorización)
  → Module Service (reglas de negocio)
    → prisma.$transaction(async (tx) => {
        queries tipadas con tx
        audit.log({ ..., tx }) (si operación sensible — misma transacción)
      })
  → Respuesta tipada al cliente
```

**Frontera entre capas**:
- `app/` (Server Actions): puntos de entrada. No contienen lógica de negocio
  ni queries Prisma directas. Invocan el servicio del módulo correspondiente.
- `modules/X/services/`: reglas de negocio, orquestación de Prisma y auditoría.
  Acceden a Prisma Client directamente (sin patrón Repository — KISS/YAGNI).
- `modules/X/validators/`: schemas Zod para validación de input.
- `lib/`: infraestructura sin conocimiento de dominio — funciones puras,
  utilidades criptográficas, cliente de BD, adaptador de email, wrapper de
  protección de Server Actions. Ejemplos: `hashPassword()`, `generateToken()`,
  `hashToken()`, `protectedAction()`, `ResendAdapter`.

## Module Dependency Map

```text
┌─────────────────────────────────────────────────────────────┐
│                        app/ (pages)                         │
│  Orquesta módulos, presenta UI, maneja rutas                │
└─────────┬───────────────────────────────────────────────────┘
          │ usa
          ▼
┌─────────────────────────────────────────────────────────────┐
│                    modules/ (dominio)                        │
│                                                             │
│  ┌─────────────┐  ┌──────────┐  ┌───────────────┐          │
│  │ institution  │  │ identity │  │     auth      │          │
│  │ ───────────  │  │ ──────── │  │ ────────────  │          │
│  │ Institución  │  │ Persona  │  │ Sesiones      │          │
│  │ Niveles      │  │ Perfiles │  │ Contraseñas   │          │
│  │ Grados       │  │ Docs     │  │ Activación    │          │
│  │ Secciones    │  │          │  │ Recuperación   │          │
│  └──────┬───────┘  └────┬─────┘  └──────┬────────┘          │
│         │               │               │                   │
│  ┌──────┴───────┐  ┌────┴─────┐  ┌──────┴────────┐         │
│  │ academic-    │  │authoriz. │  │  students     │         │
│  │ periods      │  │ ──────── │  │ ───────────── │         │
│  │ ──────────── │  │ Roles    │  │ Expediente    │         │
│  │ Periodos     │  │ Permisos │  │ Asociación    │         │
│  │ Subperiodos  │  │ Contexto │  │ Estados       │         │
│  └──────────────┘  └──────────┘  └───────────────┘         │
│                                                             │
│  ┌──────────────┐  ┌──────────┐  ┌───────────────┐         │
│  │  teachers    │  │ parents  │  │   tutoring    │         │
│  │ ──────────── │  │ ──────── │  │ ────────────  │         │
│  │ Docentes     │  │ Padres   │  │ Asignaciones  │         │
│  │ Personal     │  │ Vínculos │  │ de tutoría    │         │
│  │ Asignaciones │  │          │  │               │         │
│  └──────────────┘  └──────────┘  └───────────────┘         │
│                                                             │
│  ┌──────────────────────────────────────────────────┐       │
│  │                    audit                          │       │
│  │  Log inmutable — transversal a todos los módulos  │       │
│  └──────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────┘
          │ usa
          ▼
┌─────────────────────────────────────────────────────────────┐
│                     lib/ (infraestructura)                   │
│  db (Prisma) │ security (crypto) │ email (Resend) │ actions │ errors │
└─────────────────────────────────────────────────────────────┘
```

### Module Responsibilities and Boundaries

| Módulo | Responsabilidad | Depende de | NO depende de |
|--------|----------------|------------|---------------|
| `institution` | CRUD institución, niveles, grados, secciones. Jerarquía y validaciones de desactivación/archivado (FR-INS-001–006, FR-INS-010). | `audit` | Ningún módulo de personas |
| `academic-periods` | Periodos, subperiodos, estados (activo/cerrado/planificado), cierre con auto-finalización de asignaciones (FR-INS-007–009). | `institution`, `audit` | — |
| `identity` | Persona (datos de identidad compartidos), perfiles institucionales, unicidad tipo+número documento, actualización de documentos (FR-AUT-015–019). | `audit` | `auth`, `authorization` |
| `auth` | Cuentas de acceso, sesiones, contraseñas, activación, recuperación, rate limiting (FR-AUT-001–014). | `identity`, `audit`, `lib/email` | `authorization` |
| `authorization` | Roles, permisos atómicos, resolución contextual, asignación/revocación (FR-ROL-001–008). | `identity`, `auth`, `audit` | — |
| `students` | Expediente estudiantil, asociación a sección, estados, historial, búsqueda contextual (FR-EST-001–009). | `identity`, `institution`, `academic-periods`, `audit` | `auth` |
| `teachers` | Docentes, personal administrativo, asignación institucional a secciones, estados, historial (FR-DOC-001–007). | `identity`, `institution`, `academic-periods`, `audit` | — |
| `parents` | Padres/apoderados, vinculación con estudiantes, ciclo de vida de vínculos, restricción de acceso (FR-APO-001–009). | `identity`, `students`, `audit` | — |
| `tutoring` | Asignación de tutoría a grupos (secciones), restricción de unicidad por grupo/periodo, historial (FR-ROL-009). | `authorization`, `institution`, `academic-periods`, `audit` | — |
| `audit` | Log inmutable, registro de operaciones sensibles (FR-SEG-001–008). | `lib/db` | Todos (es transversal; no depende de módulos de dominio) |

## Naming Conventions

| Elemento | Convención | Ejemplo |
|----------|-----------|---------|
| Archivos/carpetas | kebab-case | `academic-periods/`, `create-student.ts` |
| Componentes React | PascalCase | `StudentForm`, `SectionList` |
| Funciones/variables | camelCase | `createStudent`, `activeRoles` |
| Tipos/interfaces | PascalCase | `StudentProfile`, `AuditEntry` |
| Constantes | SCREAMING_SNAKE_CASE | `MAX_LOGIN_ATTEMPTS`, `SESSION_DURATION` |
| Tablas BD (Prisma) | PascalCase (modelo), snake_case (columnas en DB) | `model Person`, `document_type` |
| Rutas URL | kebab-case | `/estudiantes/nuevo`, `/periodos/configurar` |
| Server Actions | camelCase con prefijo de acción | `createStudent`, `approveLink` |

## Architecture Decision Records

Las siguientes decisiones arquitectónicas se documentan como ADR en `research.md`:

1. **ADR-001**: Next.js como framework full-stack (monolito modular)
2. **ADR-002**: PostgreSQL como motor de base de datos
3. **ADR-003**: Prisma como ORM
4. **ADR-004**: Autenticación propia con sesiones (sin OAuth/JWT por defecto)
5. **ADR-005**: Resend como servicio de correo transaccional
6. **ADR-006**: Autorización contextual mediante evaluación por operación
7. **ADR-007**: Auditoría como tabla append-only con triggers de base de datos

## Complexity Tracking

> No hay violaciones de la Constitución que requieran justificación.
> Todas las decisiones respetan los principios I–IX y la Política de
> Selección Tecnológica.
