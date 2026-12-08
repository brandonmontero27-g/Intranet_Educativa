# Research: Fundamentos de la Intranet Educativa

**Feature**: 001-fundamentos-intranet | **Date**: 2026-11-28

## Table of Contents

1. [ADR-001: Framework full-stack](#adr-001-framework-full-stack)
2. [ADR-002: Motor de base de datos](#adr-002-motor-de-base-de-datos)
3. [ADR-003: ORM / Capa de acceso a datos](#adr-003-orm--capa-de-acceso-a-datos)
4. [ADR-004: Sistema de autenticación](#adr-004-sistema-de-autenticación)
5. [ADR-005: Servicio de correo electrónico](#adr-005-servicio-de-correo-electrónico)
6. [ADR-006: Modelo de autorización contextual](#adr-006-modelo-de-autorización-contextual)
7. [ADR-007: Estrategia de auditoría](#adr-007-estrategia-de-auditoría)
8. [Decisiones complementarias](#decisiones-complementarias)

---

## ADR-001: Framework full-stack

### Decision

Next.js 15 (App Router) con TypeScript como framework full-stack monolítico.

### Rationale

- **Monolito modular**: La Constitución (Principio I) exige monolito modular
  sin microservicios prematuros. Next.js permite frontend y backend en un solo
  proyecto con Server Components, Server Actions y API routes.
- **TypeScript unificado**: Un solo lenguaje para toda la codebase elimina
  fricción entre frontend y backend, y habilita el tipado seguro extremo a
  extremo que exige el Principio II (prohibición de `any`).
- **React Server Components**: Renderizado en servidor reduce JavaScript en
  cliente, mejora tiempo de carga inicial (< 3s target) y SEO.
- **Server Actions**: Mutaciones tipadas sin capa REST intermedia para
  operaciones CRUD internas, reduciendo complejidad sin sacrificar seguridad.
- **Estabilidad y comunidad**: Next.js es el framework React más adoptado,
  con documentación activa, LTS de Vercel, y ecosistema maduro. Cumple el
  lineamiento de la Constitución de priorizar tecnologías estables.
- **Despliegue flexible**: Desplegable en Node.js (cualquier hosting Linux),
  Docker, o plataformas como Vercel/Railway. Sin vendor lock-in para la
  aplicación.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| Remix | Ecosistema más pequeño; menos componentes de UI compatibles; menor comunidad en español. |
| NestJS + React SPA | Dos proyectos separados; más complejidad operativa; viola espíritu de monolito modular simple. |
| Laravel + Inertia | Cambio de lenguaje (PHP); no unifica tipado frontend-backend; equipo debe dominar dos lenguajes. |
| Django + React SPA | Mismo problema: dos lenguajes, dos proyectos, más complejidad. |

---

## ADR-002: Motor de base de datos

### Decision

PostgreSQL 16.

### Rationale

- **Integridad referencial**: PostgreSQL ofrece foreign keys, CHECK
  constraints, UNIQUE constraints compuestos y triggers nativos. Esencial
  para la integridad que exige el Principio V (unicidad tipo+número
  documento, jerarquía institución→nivel→grado→sección).
- **Transacciones ACID**: Garantiza consistencia transaccional para
  operaciones que afectan múltiples tablas (cierre de periodo con
  auto-finalización de asignaciones FR-INS-009).
- **Bloqueo optimista**: Soporte nativo para row-level locking y `xmin`
  para implementar bloqueo optimista (NFR-005, edge case de concurrencia).
- **JSON/JSONB**: Tipos nativos para datos semi-estructurados si se
  necesita flexibilidad en atributos configurables (ej. categorías de
  género PEN-001).
- **Madurez y comunidad**: > 25 años de desarrollo; documentación exhaustiva;
  soporte a largo plazo. La base de datos relacional más avanzada de código
  abierto.
- **Costo**: Open source, sin costos de licencia. Hosting asequible en
  cualquier proveedor (Neon, Supabase, Railway, AWS RDS, autohosted).
- **Escalabilidad futura**: Soporta schemas separados o row-level security
  para futura multiinstitucionalidad (Principio VI) sin migración de motor.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| MySQL 8 | Menor soporte para CHECK constraints, JSON parcial, triggers menos expresivos. |
| SQLite | No soporta concurrencia de escritura; inadecuado para aplicación web multiusuario. |
| MongoDB | No relacional; no garantiza integridad referencial nativa; el dominio es inherentemente relacional. |
| SQL Server | Licenciamiento comercial; no aporta ventaja técnica sobre PostgreSQL para este caso. |

---

## ADR-003: ORM / Capa de acceso a datos

### Decision

Prisma ORM 6.

### Rationale

- **Type safety end-to-end**: Prisma genera tipos TypeScript desde el schema,
  eliminando desincronización entre modelo y código. Alineado con Principio II
  (tipado seguro, sin `any`).
- **Migraciones declarativas**: Schema declarativo + migraciones SQL
  versionadas. Cada cambio es trazable en Git (Principio IX).
- **Prisma Client**: API de consulta tipada que previene inyección SQL por
  diseño (Principio III, OWASP Top 10).
- **Introspección y seeding**: Herramientas para seed de datos iniciales
  (superadmin, roles de referencia) y validación de schema.
- **Transacciones**: API de transacciones interactivas para operaciones
  multi-tabla (ej. cierre de periodo con auto-finalización).
- **Ecosystem**: Integración nativa con Next.js; amplia documentación;
  extensiones para soft delete, audit logging.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| Drizzle ORM | API menos madura; documentación más dispersa; menos herramientas de migración. Viable alternativa futura. |
| Knex.js | Query builder, no ORM completo; requiere más código manual para tipado; migraciones menos declarativas. |
| TypeORM | Decoradores pesados; patrones incompatibles con Server Components; documentación fragmentada. |
| SQL directo (pg) | Sin type safety automático; mayor superficie para inyección SQL; más código boilerplate. |

---

## ADR-004: Sistema de autenticación

### Decision

Autenticación propia basada en sesiones de base de datos, sin dependencia
de proveedores OAuth ni tokens JWT para sesiones.

### Rationale

- **Requisitos del spec**: El sistema requiere registro administrativo
  exclusivo (FR-AUT-001), no hay autoregistro ni login social. Las cuentas
  las crea el administrador. Esto elimina la necesidad de OAuth providers.
- **Sesiones revocables**: Las sesiones almacenadas en BD son inmediatamente
  revocables (FR-AUT-009, FR-AUT-011, desactivación de cuenta invalida
  sesiones). Los JWT no permiten revocación inmediata sin blacklist.
- **Control total**: Permite implementar rate limiting (FR-AUT-012), bloqueo
  temporal progresivo, registro de intentos (FR-AUT-013), y flujo de
  activación/recuperación por correo (FR-AUT-004, FR-AUT-010) sin restricciones
  de frameworks de terceros.
- **Simplicidad**: Sin dependencias externas de autenticación; sin vendor
  lock-in. KISS (Principio II).
- **Seguridad**: Contraseñas con argon2id + salt (FR-AUT-007); cookies
  HttpOnly, Secure, SameSite=Lax para tokens de sesión (valor por defecto
  de Next.js; Strict bloquearía navegación desde enlaces de email de
  activación/recuperación); CSRF protection integrada con Server Actions
  de Next.js.

### Implementation Notes

- Hash de contraseñas: `argon2id` (ganador de Password Hashing Competition,
  resistente a GPU/ASIC).
- Sesiones: tabla `Session` en PostgreSQL con `token_hash` (SHA-256 del token),
  `userId`, `expiresAt`, `createdAt`, `ipAddress`. Cookie HttpOnly con el token
  raw. Al verificar sesión: `SHA-256(cookie_token)` → buscar en `token_hash`.
- Tokens de activación y recuperación: se genera token con
  `crypto.randomBytes(32)`, se envía al usuario (por correo o enlace), y se
  almacena solo `SHA-256(token)` en BD. Al verificar: se hashea el token
  recibido y se compara contra el hash almacenado. El token raw nunca se
  persiste en base de datos.
- Rate limiting: contador de intentos por IP/email con ventana deslizante;
  bloqueo temporal progresivo (1min, 5min, 15min).
- Activación: token de un solo uso con expiración configurable, enviado por
  correo. El usuario establece contraseña al activar.
- Recuperación: token de un solo uso con expiración configurable. Invalida
  sesiones previas al cambiar contraseña.

### Risks & Mitigations

| Riesgo | Impacto | Mitigación |
|--------|---------|-----------|
| Timing attack en comparación de hashes | Podría revelar si un email existe por diferencia de tiempo de respuesta | Usar función de comparación constant-time nativa de argon2id para contraseñas; para tokens, la comparación es contra SHA-256 (hash primero, luego lookup por igualdad — no hay timing leak en lookup de BD) |
| Session fixation | Atacante fija un token de sesión antes del login y obtiene acceso tras autenticación | Generar nuevo token de sesión tras cada login exitoso; no reutilizar ni aceptar un token pre-login. Las sesiones existentes de otros logins previos permanecen válidas (ver política de sesiones concurrentes). |
| Entropy insuficiente en tokens | Tokens predecibles permiten fuerza bruta | `crypto.randomBytes(32)` (256 bits de entropía) para todos los tokens (sesión, activación, recuperación). No usar Math.random ni UUIDs como tokens |
| CSRF en Server Actions | Atacante invoca Server Action desde sitio externo | Server Actions de Next.js incluyen verificación de Origin automática; cookies configuradas explícitamente con SameSite=Lax como defensa complementaria (decisión deliberada, no default implícito — ver tabla de cookie de sesión). SameSite=Strict se descartó porque bloquea la navegación autenticada desde enlaces de email de activación/recuperación. |
| Rehashing de contraseñas | Si se migra de argon2id a otro algoritmo, contraseñas existentes quedan con hash antiguo | Al login exitoso, si el hash almacenado usa un algoritmo distinto al vigente, re-hashear con el algoritmo actual y actualizar en BD de forma transparente |
| Compromiso de base de datos | Atacante obtiene acceso de lectura a la BD | Tokens almacenados como SHA-256 (no en claro); contraseñas con argon2id. Un dump de BD no permite suplantar sesiones ni activar cuentas |

### Ciclo de vida de sesión

Parámetros configurables mediante variables de entorno:

| Parámetro | Default | Variable de entorno | Descripción |
|-----------|---------|---------------------|-------------|
| Duración máxima absoluta | 24 horas | `SESSION_MAX_DURATION` | Tiempo máximo desde la creación de la sesión. Al expirar, el usuario debe autenticarse de nuevo. |
| Timeout de inactividad | 2 horas | `SESSION_INACTIVITY_TIMEOUT` | Tiempo sin actividad (sin requests autenticados) antes de invalidar la sesión. Se evalúa contra `last_active_at`. |
| Sesiones concurrentes máximas | Sin límite (v1) | — | En v1 no se limitan sesiones concurrentes. Cada login genera un nuevo token sin invalidar sesiones previas (compatibilidad con múltiples dispositivos). La protección de session fixation se logra generando un nuevo token por login, no invalidando los existentes. El administrador puede invalidar sesiones manualmente. PEN: evaluar límite en v2. |
| Renovación de actividad | Por request | — | `last_active_at` se actualiza en cada request autenticado (middleware de sesión). La sesión NO extiende `expires_at`; la duración absoluta es fija. |

**Cookie de sesión**:

| Atributo | Valor | Justificación |
|----------|-------|---------------|
| `HttpOnly` | `true` | Impide acceso desde JavaScript del cliente |
| `Secure` | `true` | Solo sobre HTTPS |
| `SameSite` | `Lax` | Configuración explícita (no depender del default del framework). Permite navegación desde enlaces externos (email de activación/recuperación). Strict se descartó deliberadamente porque bloquearía esos flujos críticos. La cookie se establece con `SameSite=Lax` de forma programática en la respuesta de login. |
| `Path` | `/` | Disponible en todas las rutas |
| `Max-Age` | Igual a `SESSION_MAX_DURATION` | Sincronizado con duración de sesión en BD |

**Invalidación de sesiones**: Las sesiones se invalidan (soft delete o marca de expiración) en los siguientes eventos:
- Logout explícito del usuario
- Cambio de contraseña (todas las sesiones previas, FR-AUT-011)
- Desactivación de cuenta por administrador (todas las sesiones)
- Expiración por duración máxima o inactividad (verificado en middleware)

**Nota**: La desactivación de un perfil (FR-DOC-007) NO invalida sesiones.
Los permisos del perfil inactivo se restringen vía `canPerform`, no vía
invalidación de sesión.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| NextAuth.js (Auth.js) | Diseñado para OAuth/social login; añade abstracción innecesaria para auth administrativa pura; callback hooks dificultan control fino de flujos custom (activación, rate limiting). |
| Lucia Auth | Proyecto descontinuado en 2024; sin mantenimiento activo. |
| JWT (stateless) | No permite revocación inmediata de sesiones (requisito explícito); requiere blacklist que anula la ventaja stateless. |
| Clerk / Auth0 | Dependencia externa; costo por usuario; datos de autenticación fuera del control del sistema; viola minimización de dependencias. |

---

## ADR-005: Servicio de correo electrónico

### Decision

Resend como servicio de correo transaccional, con capa de abstracción
(patrón adaptador) conforme a la Constitución.

### Rationale

- **Constitución**: El lineamiento de integración exige capa de abstracción
  para poder cambiar de proveedor sin modificar lógica de negocio.
- **Resend**: API moderna, SDK TypeScript nativo, integración con React Email
  para templates tipados. Pricing transparente (3.000 emails/mes gratis;
  plan desde $20/mes para escala superior).
- **Deliverability**: Infraestructura optimizada para correo transaccional
  (activaciones, recuperaciones), no marketing. Alta tasa de entrega.
- **Reintentos**: La capa adaptadora implementa reintentos configurables
  conforme a FR-AUT-004 y FR-AUT-010 (decisión de clarificación #5).
- **Simplicidad**: SDK mínimo, sin configuración compleja. KISS.

### Adapter Interface

```text
EmailAdapter
  ├── sendActivationEmail(to, token, retryConfig)
  ├── sendRecoveryEmail(to, token, retryConfig)
  └── getDeliveryStatus(messageId) → pending | sent | delivered | failed
```

La lógica de negocio invoca `EmailAdapter`; la implementación concreta
(`ResendAdapter`) es intercambiable por otro proveedor (SendGrid, AWS SES)
sin cambiar módulos de dominio.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| SendGrid | Más complejo; SDK menos idiomático para TypeScript; pricing menos transparente para volúmenes bajos. |
| AWS SES | Requiere cuenta AWS y configuración de IAM; overhead de infraestructura para una institución educativa. |
| Nodemailer + SMTP | Requiere servidor SMTP propio o credenciales institucionales; deliverability inferior; más mantenimiento. |
| Postmark | Comparable a Resend; SDK menos moderno; precio similar. Viable alternativa. |

---

## ADR-006: Modelo de autorización contextual

### Decision

Autorización evaluada por operación con resolución contextual: el sistema
evalúa cada solicitud considerando el rol activo, los recursos asignados
(secciones, estudiantes vinculados) y las relaciones del usuario. No se
implementa una unión simple de permisos de todos los roles.

### Rationale

- **Requisito explícito**: FR-ROL-003 y FR-ROL-004 exigen resolución
  contextual. La Constitución prohíbe escalación de privilegios por
  combinación de roles.
- **Permisos atómicos**: FR-ROL-007 define permisos como unidades atómicas
  (operación × recurso × contexto). Esto se implementa como funciones de
  evaluación que reciben el contexto completo de la solicitud.
- **Sin RBAC plano**: Un RBAC tradicional (role → permissions → grant) no
  captura el contexto (docente accede solo a SUS secciones, padre solo a
  SUS hijos vinculados). Se necesita ABAC (Attribute-Based Access Control)
  o su equivalente funcional.

### Implementation Approach

```text
canPerform(userId, action, resource, context) → boolean

Donde:
  - userId: identidad del solicitante
  - action: permiso atómico (ej. "students:list", "students:read-profile")
  - resource: recurso específico (ej. sectionId, studentId)
  - context: datos adicionales (periodo académico, institución)

Evaluación:
  1. Obtener roles activos del usuario
  2. Para cada rol, verificar si tiene el permiso `action`
  3. Para cada rol con el permiso, verificar restricciones contextuales:
     - Docente: ¿la sección está en sus asignaciones vigentes?
     - Padre: ¿el estudiante está en sus vínculos autorizados?
     - Tutor: ¿el grupo está en sus asignaciones de tutoría vigentes?
  4. Resultado: true si AL MENOS un rol concede acceso en su contexto
     específico (sin unión de contextos entre roles)
```

Los permisos atómicos para módulos futuros (matrícula, calificaciones) se
registrarán en las especificaciones de cada módulo (PEN-003).

### Evaluación multi-perfil y alcance de datos

Cuando una persona tiene múltiples perfiles (ej. docente + padre), cada
rol se evalúa en su propio contexto aislado. La evaluación de `canPerform`
no mezcla contextos entre roles y **evalúa el estado del perfil como
condición necesaria** (FR-DOC-007):

- **Docente activo** con secciones 3°A y 4°B: solo accede a estudiantes
  de esas secciones, con nivel de detalle de docente (expediente académico).
- **Padre** con vínculo autorizado al estudiante X en 5°C: solo accede a
  información de X, con nivel de detalle de padre (información básica).
- **Docente inactivo**: `canPerform` verifica `TeacherProfile.status`; al
  estar inactivo, los roles vinculados a ese perfil no otorgan permisos
  aunque la asignación del rol siga vigente. La cuenta permanece activa
  si existen otros perfiles con roles vigentes (ej. perfil de padre).
- **Sin cruce de contextos**: el rol de docente no concede acceso a 5°C
  (no es sección asignada), y el rol de padre no concede acceso a 3°A ni
  4°B (no hay vínculo autorizado con esos estudiantes).

**Gate de estado de perfil en `canPerform`**: Para roles vinculados a
perfiles institucionales (docente, tutor, personal administrativo, padre),
la evaluación verifica:
1. El perfil asociado existe y su estado es 'active' (o 'on_leave' con
   permisos restringidos según políticas).
2. El recurso solicitado está en el contexto del perfil (secciones
   asignadas, vínculos autorizados).
3. La cuenta está activa (status = 'active').

Si cualquiera de estas condiciones falla, el acceso se deniega para ese
rol. `canPerform` continúa evaluando otros roles disponibles.

El nivel de detalle de los datos retornados depende del rol que concede
el acceso (`grantingRole`). Si una operación es concedida por el rol
docente, se aplica la vista de datos de docente. Si es concedida por el
rol padre, se aplica la vista de padre (más restringida). Los contratos
de consulta (`listStudentsBySection`, `getStudentProfile`,
`searchStudents`) documentan qué campos son visibles según el rol que
autoriza el acceso.

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| RBAC plano (Casbin, CASL) | No captura contexto relacional (secciones asignadas, hijos vinculados); requiere workarounds que anulan la simplicidad. |
| Policy engine externo (OPA, Cedar) | Sobreingeniería para una institución; introduce dependencia externa y complejidad operativa. Principio II (KISS/YAGNI). |
| Middleware por ruta | Demasiado grueso; no permite control a nivel de recurso individual. |

---

## ADR-007: Estrategia de auditoría

### Decision

Tabla de auditoría append-only en PostgreSQL con inserción desde la capa
de servicio. Los registros son inmutables.

### Rationale

- **Requisitos**: FR-SEG-001–003 exigen log inmutable con campos específicos
  (usuario, operación, entidad, valores anteriores/nuevos, motivo, fecha,
  origen).
- **Append-only**: La tabla no permite UPDATE ni DELETE. Implementado con
  REVOKE de permisos de UPDATE/DELETE al rol de aplicación + trigger que
  rechaza operaciones de modificación.
- **Inserción desde servicio**: Cada módulo de dominio invoca
  `audit.log({ operation, entity, before, after, reason, tx? })` dentro
  de la misma transacción que la mutación de negocio. Esto garantiza
  atomicidad (la auditoría se revierte si la mutación falla) y es
  explícito y trazable, alineado con la lista de operaciones auditables
  de FR-SEG-001.
- **Campos como diff**: `before_value` y `after_value` como JSONB registran
  solo los campos afectados por la operación (diff), no snapshots completos.
  Campos sensibles excluidos siempre: password_hash, token_hash, secretos
  criptográficos. Para datos de menores, se aplica minimización adicional:
  solo los campos relevantes para la operación auditada. Esto cumple
  FR-SEG-005 (minimización) y Principio IV (protección de menores) sin
  sacrificar la trazabilidad exigida por FR-SEG-001–002.
- **Acceso restringido**: FR-SEG-004 restringe lectura a Superadministrador,
  Director y Administrador con permiso explícito. Implementado vía
  autorización contextual (ADR-006).

### Alternatives Considered

| Alternativa | Razón de descarte |
|-------------|-------------------|
| DB triggers automáticos | Capturan todo cambio pero no incluyen contexto de negocio (motivo, usuario lógico, operación semántica). No cubren FR-SEG-002. |
| Event sourcing | Sobreingeniería masiva; el dominio no lo justifica; viola KISS/YAGNI. |
| Log externo (ELK, Loki) | No garantiza inmutabilidad ni integridad referencial; más infraestructura. Los registros de auditoría son datos de negocio, no telemetría operativa. |

---

## Decisiones complementarias

### Validación

- **Zod** para validación de datos en ambos lados (cliente y servidor).
  Un solo schema define validación + tipos TypeScript. Satisface Principio
  III (validación servidor obligatoria, cliente complementaria).
- Validación en Server Actions antes de invocar lógica de dominio.
- Prisma valida restricciones a nivel de BD como última línea de defensa.

### UI Components

- **shadcn/ui** como capa base de componentes (accesibles, unstyled,
  componibles). Estilo mediante TailwindCSS.
- Componentes personalizados sobre shadcn/ui para formularios complejos
  del dominio educativo.
- Responsive design mobile-first (360px+) conforme a NFR-001.
- WCAG 2.1 AA como referencia conforme a NFR-002.

### Concurrencia

- **Bloqueo optimista** mediante campo `version` (integer) en entidades
  con riesgo de edición concurrente (asignaciones, estados de estudiante).
  Prisma permite optimistic locking con un campo `version` manual y
  actualizaciones condicionadas: `update({ where: { id, version },
  data: { version: { increment: 1 }, ... } })`. Si la versión no coincide,
  Prisma lanza `PrismaClientKnownRequestError` (P2025), que el servicio
  traduce a error de conflicto. Prisma no tiene un atributo `@version`
  nativo; el campo y la lógica de incremento son responsabilidad del
  servicio.
- En caso de conflicto: rechazo con mensaje claro al usuario (NFR-003).

### Despliegue

- **Docker** para contenerización. Dockerfile multi-stage (build + runtime).
- **Docker Compose** para desarrollo local (app + PostgreSQL).
- Despliegue en producción: cualquier hosting que soporte Docker o Node.js
  (Railway, Fly.io, VPS con Docker, AWS ECS). Sin vendor lock-in.
- Variables de entorno para configuración (DATABASE_URL, RESEND_API_KEY,
  SESSION_SECRET, INIT_SECRET, EMAIL_TOKEN_KEY, etc.). Nunca en código
  fuente (Principio III). `INIT_SECRET` protege la inicialización del
  superadmin y debe eliminarse o rotarse tras su uso. `EMAIL_TOKEN_KEY`
  se usa para cifrar tokens en EmailDelivery (AES-256-GCM) y reconstruir
  enlaces durante reintentos.

### Branching Strategy

- `main`: rama principal protegida, solo merges vía PR.
- `develop`: rama de integración.
- `feature/XXX-description`: ramas de feature desde develop.
- `fix/XXX-description`: ramas de bugfix.
- Commits convencionales: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`.
- No commits directos a main ni develop.

### Protección de Server Actions

Todas las Server Actions que no sean explícitamente públicas (login,
activación de cuenta, solicitud de recuperación de contraseña) deben
seguir un patrón obligatorio de protección:

```text
protectedAction(action, permission, context?) → wrappedAction

Flujo:
  1. getSession() → si no hay sesión válida → error UNAUTHORIZED
  2. Zod.parse(input) → si falla validación → error VALIDATION_ERROR
  3. canPerform(session.userId, permission, context) → si no → error FORBIDDEN
  4. Invocar moduleService.operation(input, session):
     a. prisma.$transaction(async (tx) => {
          // mutación de negocio con tx
          // audit.log({ ..., tx }) — misma transacción
        })
  5. Retornar resultado tipado
```

**Nota**: `protectedAction` NO ejecuta la auditoría; esa responsabilidad
es del servicio del módulo, dentro de la transacción. `protectedAction`
se limita a orquestar sesión, validación y autorización. Esto garantiza
que mutación + auditoría sean atómicas (mismo `$transaction`).

Las acciones públicas de autenticación (login, activateAccount,
resetPassword, requestPasswordReset) verifican sus propias precondiciones
sin usar este wrapper, pero sí aplican validación Zod y rate limiting.

La ocultación de elementos de interfaz (botones, menús) es una mejora
de UX, no un mecanismo de autorización. Toda verificación de permisos
ocurre en el servidor, dentro de la Server Action o Server Component.

### Reintentos de correo electrónico

FR-AUT-004 y FR-AUT-010 exigen reintentos automáticos configurables.
La entidad EmailDelivery registra el estado de cada envío, pero se
necesita un mecanismo que procese los reintentos pendientes.

**Estrategia**: Cron job ligero como proceso independiente del servidor
Next.js. Un script Node.js ejecutado por el scheduler del sistema
operativo (cron en Linux, Task Scheduler en Windows) o por un servicio
de cron del hosting (Railway cron, Vercel cron, etc.):

```text
Frecuencia: cada 5 minutos
Query: EmailDelivery WHERE status IN ('pending', 'failed')
       AND retry_count < max_retries
       AND (last_attempt_at IS NULL
            OR last_attempt_at < NOW() - retry_interval)
Acción: Intentar envío via EmailAdapter; actualizar status, retry_count,
        last_attempt_at. Si retry_count >= max_retries → status = 'failed'
        definitivo.
```

**Prevención de procesamiento concurrente**: Si dos instancias del cron
job se ejecutan simultáneamente (ej. deploy + cron overlap), ambas
podrían seleccionar los mismos emails pendientes. Solución: usar
`SELECT ... FOR UPDATE SKIP LOCKED` de PostgreSQL. Las filas
seleccionadas quedan bloqueadas a nivel de transacción; una instancia
concurrente las omite automáticamente. No se requiere campo `locked_at`
adicional: el lock de fila se libera al finalizar la transacción (commit
o rollback por crash).

**Reconstrucción de enlaces durante reintentos**: El token raw no se
almacena en texto plano (solo se guarda su SHA-256 para verificación).
Para que el cron de reintentos pueda reconstruir la URL del enlace de
activación/recuperación, EmailDelivery almacena el token cifrado
(`token_payload_encrypted`) con AES-256-GCM usando la variable de
entorno `EMAIL_TOKEN_KEY`. El cron descifra el token, construye la URL
y envía el email. Tras consumir el token (activación o reset exitoso),
`token_payload_encrypted` se establece a NULL.

**Idempotencia por clave pre-generada**: Cada intento de envío genera
un `idempotency_key` (UUID) **antes** de la llamada de red y lo
almacena en EmailDelivery. El flujo de reintento:

```text
Fase 1 (Preparación — transacción):
  1. SELECT ... FOR UPDATE SKIP LOCKED
  2. Generar idempotency_key = uuid()
  3. Almacenar idempotency_key en EmailDelivery
  4. COMMIT

Fase 2 (Envío — sin transacción):
  5. Descifrar token_payload_encrypted
  6. Construir URL con token
  7. Enviar via Resend con header Idempotency-Key
  8. Si éxito: UPDATE EmailDelivery SET status='sent', external_id=...,
     retry_count++, last_attempt_at=NOW()
  9. Si fallo: UPDATE EmailDelivery SET last_error=..., retry_count++,
     last_attempt_at=NOW()
```

**Garantías de idempotencia de Resend**: Resend soporta el header
`Idempotency-Key` en POST /emails. Si la misma clave se usa dentro de
24 horas, Resend retorna la respuesta cacheada sin re-enviar. Esto
protege el escenario de interrupción entre fase 2 paso 7 y paso 8.

**Escenario de interrupción entre proveedor y BD**: Si la app se
interrumpe después de que Resend acepta el email (paso 7) pero antes
de actualizar EmailDelivery (paso 8):
- La transacción de fase 1 ya hizo commit: el `idempotency_key` está
  almacenado y el `retry_count` no cambió aún.
- El siguiente ciclo del cron selecciona la misma fila (status aún
  'pending').
- Genera un **nuevo** `idempotency_key` (fase 1 paso 2), sobreescribe
  el anterior.
- Envía con la nueva clave → Resend trata como envío nuevo → el usuario
  recibe un email duplicado con el mismo token válido (el hash no cambió).
- Impacto aceptable: el usuario recibe un email extra; el token sigue
  siendo válido. No hay riesgo de seguridad ni inconsistencia de datos.

**Registro de errores**: El campo `last_error` de EmailDelivery almacena
el mensaje de error del último intento fallido (ej. "Invalid recipient",
"Rate limited", "Provider timeout"). Permite diagnóstico sin consultar
logs del servidor.

**Tratamiento de reintentos agotados**: Cuando `retry_count >= max_retries`,
el status pasa a `'failed'` definitivo. Comportamiento:
- El registro permanece en EmailDelivery como evidencia.
- No se reintenta automáticamente.
- La operación `resendActivationEmail` permite al administrador crear un
  nuevo registro de envío para el mismo usuario (nuevo token si aplica).
- PEN: Evaluar notificación al administrador cuando un email alcanza
  estado terminal `'failed'` (ej. banner en dashboard o alerta interna).

**Recuperación de trabajos interrumpidos**: Si el cron job se interrumpe
(crash, timeout del proceso), la transacción de BD se revierte
automáticamente, liberando los locks de fila. Los emails no procesados
quedan disponibles para el siguiente ciclo del cron job.

**Justificación de diseño**:
- No se usa `setInterval` dentro del proceso Next.js porque el reinicio
  del servidor (deploy, crash) reiniciaría el timer y podría perder
  reintentos en progreso.
- No se introduce Redis ni BullMQ (KISS/YAGNI): el volumen estimado
  (~50 correos/día) no justifica infraestructura de colas.
- El proveedor de correo permanece desacoplado vía EmailAdapter (ADR-005).
- El script de reintentos es un entry point separado (`src/lib/email/retry-job.ts`)
  que reutiliza el adaptador de email y el cliente Prisma existentes.

### Operaciones transaccionales

La Constitución (Principio V) exige que las operaciones que afectan
múltiples tablas se ejecuten dentro de transacciones. Las siguientes
operaciones compuestas requieren atomicidad mediante Prisma `$transaction`
(modo interactivo):

| Operación | Módulo | Tablas afectadas | Contrato |
|-----------|--------|-----------------|----------|
| closeAcademicPeriod | academic-periods | AcademicPeriod + StudentSectionAssociation + TeacherSectionAssignment + TutoringAssignment + AuditLog | institution.md |
| changeStudentStatus | students | StudentProfile + StudentSectionAssociation + StudentStateTransition + AuditLog | students.md |
| reassignStudentSection | students | StudentSectionAssociation (cierre) + StudentSectionAssociation (nueva) + AuditLog | students.md |
| changeTeacherStatus | teachers | TeacherProfile + AuditLog | teachers.md |
| reassignTeacherSection | teachers | TeacherSectionAssignment (cierre) + TeacherSectionAssignment (nueva) + AuditLog | teachers.md |
| changeStaffStatus | teachers | StaffProfile + AuditLog | teachers.md |
| reassignTutor | tutoring | TutoringAssignment (cierre) + TutoringAssignment (nueva) + AuditLog | teachers.md |
| initializeSuperAdmin | auth | Person + UserAccount + UserRole + AuditLog | auth.md |

**Patrón**: Prisma `$transaction` interactivo permite ejecutar múltiples
operaciones secuenciales dentro de una transacción de BD. Si cualquier
paso falla (error de validación, constraint violation, timeout), todos
los cambios se revierten automáticamente. El timeout de la transacción
se configura según la operación (default: 5s; closeAcademicPeriod: 30s
por volumen potencial de finalizaciones).

### Arquitectura de servicios

La cadena de ejecución sigue un flujo lineal:

```text
Server Action (entry point)
  → protectedAction (sesión + Zod + autorización)
  → Module Service (lógica de negocio)
    → prisma.$transaction(async (tx) => {
        mutación con tx
        audit.log({ ..., tx }) (si operación sensible)
      })
  → Respuesta tipada
```

**Decisiones de layering**:

- **Server Actions** son puntos de entrada, no lógica de negocio. Invocan
  el servicio del módulo correspondiente. No contienen queries Prisma
  directas ni reglas de dominio.
- **Module Services** (`modules/X/services/`) encapsulan reglas de negocio
  y orquestan llamadas a Prisma. Acceden a Prisma Client directamente (no
  hay patrón Repository intermedio). Prisma ya proporciona type safety y
  abstracción de queries; un Repository adicional sería una capa sin valor
  agregado para esta escala (KISS/YAGNI).
- **Prisma Client** (`lib/db/client.ts`) es singleton, importado por los
  servicios. Para operaciones transaccionales, el servicio usa
  `prisma.$transaction()` y pasa el transaction client a las operaciones
  internas.
- **Validators** (`modules/X/validators/`) definen schemas Zod reutilizados
  por Server Actions (validación de input) y opcionalmente por servicios
  (validación de reglas de negocio pre-query).
- **No se usa patrón Repository**: la escala del proyecto (~50 usuarios
  concurrentes, una institución) no justifica la indirección. Si en el
  futuro se requiere (ej. cambio de ORM, testing con mocks), se puede
  introducir sin refactoring masivo gracias al aislamiento por módulos.

### Métricas de rendimiento (SC-010 / NFR-006)

- **Concurrencia target**: 50 usuarios simultáneos (institución de ~2.000
  estudiantes, ~200 docentes, ~3.000 padres; pico estimado ~10% conectados).
- **Lectura**: < 200ms p95 para listas y consultas.
- **Escritura**: < 500ms p95 para operaciones con auditoría.
- **Carga inicial**: < 3s con Server Components (sin SPA hydration completa).
- Métricas a validar con load testing durante implementación.
