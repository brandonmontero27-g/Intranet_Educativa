# Data Model: Fundamentos de la Intranet Educativa

**Feature**: 001-fundamentos-intranet | **Date**: 2026-11-28

## Entity Relationship Overview

```text
┌──────────────┐
│ Institution  │
│ (FR-INS-001) │
└──────┬───────┘
       │ 1:N
       ▼
┌──────────────┐       ┌───────────────────┐
│ EducLevel    │       │ AcademicPeriod    │
│ (FR-INS-002) │       │ (FR-INS-007)      │
└──────┬───────┘       └────────┬──────────┘
       │ 1:N                    │ 1:N
       ▼                        ▼
┌──────────────┐       ┌───────────────────┐
│    Grade     │       │   SubPeriod       │
│ (FR-INS-003) │       │ (FR-INS-008)      │
└──────┬───────┘       └───────────────────┘
       │ 1:N
       ▼
┌──────────────┐
│   Section    │
│ (FR-INS-004) │
└──────────────┘
       ▲ referenced by
       │
  ┌────┴─────────────────┬──────────────────┐
  │                      │                  │
┌─┴──────────────┐ ┌────┴───────────┐ ┌───┴──────────────┐
│StudentSection  │ │TeacherSection  │ │TutoringAssign.   │
│(FR-EST-004)    │ │(FR-DOC-005)    │ │(FR-ROL-009)      │
└────────────────┘ └────────────────┘ └──────────────────┘
  ▲                  ▲                  ▲
  │                  │                  │
┌─┴──────────┐  ┌───┴────────┐   ┌────┴─────────┐
│StudentProf.│  │TeacherProf.│   │  UserAccount  │
│(FR-EST-001)│  │(FR-DOC-001)│   │  (FR-AUT-001) │
└────┬───────┘  └────┬───────┘   └───────┬───────┘
     │               │                   │
     │          ┌────┴───────┐           │
     │          │StaffProfile│           │
     │          │(FR-DOC-002)│           │
     │          └────┬───────┘           │
     │               │                   │
┌────┴───────┐  ┌────┴───────┐           │
│ParentProf. │  │            │           │
│(FR-APO-001)│  │            │           │
└────┬───────┘  │            │           │
     │          │            │           │
     ▼          ▼            ▼           │
┌────────────────────────────────┐       │
│           Person               │◄──────┘
│         (FR-AUT-015)           │ 0..1 (account)
└────────────────────────────────┘
     ▲
     │ 1:N
┌────┴───────────────┐
│ParentStudentLink   │
│(FR-APO-002–008)    │
└────────────────────┘

Transversal:
┌────────────────────┐
│    AuditLog        │
│  (FR-SEG-001–003)  │
└────────────────────┘

Authorization:
┌──────────┐    N:M    ┌────────────┐    N:M    ┌──────────────┐
│UserAcct. │◄─────────►│  UserRole  │◄─────────►│    Role      │
│          │           │            │           │(FR-ROL-001)  │
└──────────┘           └────────────┘           └──────┬───────┘
                                                       │ N:M
                                                       ▼
                                                ┌──────────────┐
                                                │  Permission  │
                                                │(FR-ROL-007)  │
                                                └──────────────┘
```

---

## Entities

### Institution

Representa la entidad educativa. FR-INS-001, FR-INS-010.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | Identificador institucional para futura multiinstitucionalidad (FR-INS-010) |
| name | VARCHAR(200) | NOT NULL | Nombre oficial |
| modular_code | VARCHAR(20) | UNIQUE, NULLABLE | Código modular (si aplica) |
| address | TEXT | NOT NULL | Dirección |
| phones | VARCHAR(100)[] | NOT NULL | Teléfonos de contacto |
| email | VARCHAR(254) | NOT NULL | Correo institucional |
| logo_url | VARCHAR(500) | NULLABLE | Logotipo (opcional) |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | Bloqueo optimista |

**Restricción v1**: En la primera versión, el sistema permite una sola institución. Validación a nivel de servicio: `createInstitution` rechaza la operación si ya existe al menos una institución. La validación usa una transacción serializable para evitar creación simultánea por solicitudes concurrentes. Esta restricción no es un constraint de BD (la tabla soporta N para futura multiinstitucionalidad, Principio VI).

### EducationLevel

Nivel educativo habilitado. FR-INS-002.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| institution_id | UUID | FK → Institution, NOT NULL | |
| name | VARCHAR(50) | NOT NULL | "Inicial", "Primaria", "Secundaria" |
| is_enabled | BOOLEAN | NOT NULL, DEFAULT TRUE | Habilitable/deshabilitable |
| display_order | INT | NOT NULL | Orden de presentación |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

**Unique**: (institution_id, name)

### Grade

Grado académico dentro de un nivel. FR-INS-003.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| education_level_id | UUID | FK → EducationLevel, NOT NULL | |
| name | VARCHAR(20) | NOT NULL | Ej. "1°", "2°", "6°" |
| display_order | INT | NOT NULL | |
| is_active | BOOLEAN | NOT NULL, DEFAULT TRUE | Para desactivación sin eliminación (FR-INS-005) |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

**Unique**: (education_level_id, name)

### Section

Sección dentro de un grado. FR-INS-004.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| grade_id | UUID | FK → Grade, NOT NULL | |
| name | VARCHAR(10) | NOT NULL | Ej. "A", "B", "C" |
| is_active | BOOLEAN | NOT NULL, DEFAULT TRUE | Para desactivación (FR-INS-005) |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

**Unique**: (grade_id, name)
**Check**: No se crean secciones en grados de niveles deshabilitados (validación en servicio)

### AcademicPeriod

Periodo académico (año escolar). FR-INS-007, FR-INS-009.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| institution_id | UUID | FK → Institution, NOT NULL | |
| name | VARCHAR(50) | NOT NULL | Ej. "2027" |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NOT NULL | |
| status | ENUM('active','closed','planned') | NOT NULL, DEFAULT 'planned' | Solo un periodo activo a la vez |
| closed_at | TIMESTAMPTZ | NULLABLE | Fecha de cierre efectivo |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | Bloqueo optimista |

**Check**: end_date > start_date
**Partial unique index**: Solo un periodo con status = 'active' por institution_id

### SubPeriod

Subperiodo dentro de un periodo académico. FR-INS-008.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| academic_period_id | UUID | FK → AcademicPeriod, NOT NULL | |
| name | VARCHAR(50) | NOT NULL | Ej. "I Bimestre", "II Trimestre" |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NOT NULL | |
| display_order | INT | NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

**Check**: end_date > start_date; fechas dentro del periodo padre
**No solapamiento**: Validación en servicio + CHECK constraint si factible

### Person

Individuo con identidad compartida. FR-AUT-015, FR-AUT-017.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| institution_id | UUID | FK → Institution, NULLABLE | NULL solo para el superadmin inicial (entidad de nivel sistema, no vinculada a institución). Todos los demás registros de persona DEBEN tener institution_id (validación de servicio). |
| first_names | VARCHAR(150) | NOT NULL | Nombres |
| last_names | VARCHAR(150) | NOT NULL | Apellidos |
| document_type | ENUM('dni','foreign_id','passport','birth_cert') | NOT NULL | Tipo de documento |
| document_number | VARCHAR(30) | NOT NULL | Número de documento |
| birth_date | DATE | NOT NULL | Fecha de nacimiento |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | Bloqueo optimista |

**Unique partial**: (institution_id, document_type, document_number) WHERE institution_id IS NOT NULL — FR-AUT-017. Unicidad de documento dentro de cada institución. El superadmin inicial (institution_id IS NULL) no participa en esta restricción; su unicidad está protegida por la regla de que solo puede existir una inicialización del sistema (FR-AUT-018).

### UserAccount

Cuenta de acceso (credenciales). FR-AUT-001–014, FR-AUT-016.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| person_id | UUID | FK → Person, UNIQUE, NOT NULL | Máximo una cuenta por persona (FR-AUT-016) |
| email | VARCHAR(254) | UNIQUE, NOT NULL | Identificador principal (FR-AUT-002) |
| password_hash | VARCHAR(255) | NULLABLE | Argon2id hash (FR-AUT-007). NULL cuando status = 'pending_activation' (el usuario establece contraseña durante activación). NOT NULL verificado por servicio para cuentas activas. |
| status | ENUM('pending_activation','active','deactivated') | NOT NULL, DEFAULT 'pending_activation' | FR-AUT-003 |
| activation_token_hash | VARCHAR(64) | NULLABLE | SHA-256 del token de activación; el token raw se envía al usuario por correo y nunca se almacena |
| activation_expires_at | TIMESTAMPTZ | NULLABLE | |
| failed_login_attempts | INT | NOT NULL, DEFAULT 0 | Para rate limiting (FR-AUT-012) |
| locked_until | TIMESTAMPTZ | NULLABLE | Bloqueo temporal |
| deactivation_reason | VARCHAR(50) | NULLABLE | 'admin', 'security' (FR-DOC-007: la desactivación de cuenta es siempre una operación administrativa explícita; ya no existe 'profile_state' como causa automática) |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | |

### Session

Sesiones activas. FR-AUT-008, FR-AUT-009, FR-AUT-013.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → UserAccount, NOT NULL | |
| token_hash | VARCHAR(64) | UNIQUE, NOT NULL | SHA-256 del token de sesión; el token raw se envía al cliente via cookie HttpOnly y nunca se almacena |
| ip_address | VARCHAR(45) | NULLABLE | IPv4 o IPv6 |
| expires_at | TIMESTAMPTZ | NOT NULL | Duración máxima configurable |
| last_active_at | TIMESTAMPTZ | NOT NULL | Para expiración por inactividad |
| created_at | TIMESTAMPTZ | NOT NULL | |

**Index**: (token_hash) para lookup rápido; (user_id) para invalidación masiva

### PasswordResetToken

Tokens de recuperación de contraseña. FR-AUT-010.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → UserAccount, NOT NULL | |
| token_hash | VARCHAR(64) | UNIQUE, NOT NULL | SHA-256 del token de recuperación; el token raw se envía al usuario por correo y nunca se almacena |
| expires_at | TIMESTAMPTZ | NOT NULL | Expiración configurable |
| used_at | TIMESTAMPTZ | NULLABLE | NULL = no usado |
| created_at | TIMESTAMPTZ | NOT NULL | |

### LoginAttempt

Registro de intentos de autenticación. FR-AUT-013.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| email | VARCHAR(254) | NOT NULL | Email intentado (puede no existir) |
| ip_address | VARCHAR(45) | NULLABLE | |
| success | BOOLEAN | NOT NULL | |
| failure_reason | VARCHAR(50) | NULLABLE | 'invalid_credentials', 'account_deactivated', 'account_pending', 'rate_limited' |
| attempted_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |

**Index**: (email, attempted_at) para rate limiting; (ip_address, attempted_at)

### Role

Roles de autorización. FR-ROL-001.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(50) | UNIQUE, NOT NULL | Ej. "superadmin", "director", "docente" |
| display_name | VARCHAR(100) | NOT NULL | Nombre visible |
| description | TEXT | NULLABLE | |
| is_system | BOOLEAN | NOT NULL, DEFAULT FALSE | Roles de referencia inicial (no eliminables) |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

Roles de referencia inicial: Superadministrador, Director, Administrador
institucional, Personal administrativo, Docente, Tutor, Padre o apoderado,
Estudiante.

### Permission

Permisos atómicos. FR-ROL-007.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| code | VARCHAR(100) | UNIQUE, NOT NULL | Ej. "students:list", "institution:edit" |
| description | VARCHAR(255) | NOT NULL | |
| module | VARCHAR(50) | NOT NULL | Módulo al que pertenece |
| created_at | TIMESTAMPTZ | NOT NULL | |

### RolePermission

Relación N:M entre Role y Permission.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| role_id | UUID | FK → Role, NOT NULL | |
| permission_id | UUID | FK → Permission, NOT NULL | |

**PK**: (role_id, permission_id)

### UserRole

Roles asignados a cuentas de usuario. FR-ROL-002, FR-ROL-005, FR-ROL-006.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → UserAccount, NOT NULL | |
| role_id | UUID | FK → Role, NOT NULL | |
| assigned_by | UUID | FK → UserAccount, NOT NULL | Usuario que asignó |
| assigned_at | TIMESTAMPTZ | NOT NULL | |
| revoked_at | TIMESTAMPTZ | NULLABLE | NULL = vigente |
| revoked_by | UUID | FK → UserAccount, NULLABLE | |

**Unique**: (user_id, role_id) WHERE revoked_at IS NULL — un usuario no tiene el mismo rol vigente dos veces.
**Validación de servicio**: FR-ROL-006 impide revocar último rol de cuenta activa.

### StudentProfile

Perfil institucional de estudiante. FR-EST-001.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| person_id | UUID | FK → Person, NOT NULL | Datos de identidad en Person |
| institution_id | UUID | FK → Institution, NOT NULL | |
| student_code | VARCHAR(20) | UNIQUE, NOT NULL | Identificador único generado (FR-EST-002) |
| gender | VARCHAR(20) | NULLABLE | Configurable (PEN-001); opcional hasta resolución |
| address | TEXT | NULLABLE | Dirección de domicilio |
| emergency_contact_name | VARCHAR(150) | NOT NULL | |
| emergency_contact_relation | VARCHAR(50) | NOT NULL | |
| emergency_contact_phone | VARCHAR(20) | NOT NULL | |
| status | ENUM('active','withdrawn','transferred','graduated') | NOT NULL, DEFAULT 'active' | FR-EST-005 |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | |

**Unique**: (person_id, institution_id) — una persona tiene un solo perfil de estudiante por institución

### StudentSectionAssociation

Asociación estudiante ↔ sección por periodo. FR-EST-004, FR-EST-007, FR-EST-008.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| student_id | UUID | FK → StudentProfile, NOT NULL | |
| section_id | UUID | FK → Section, NOT NULL | |
| academic_period_id | UUID | FK → AcademicPeriod, NOT NULL | |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NULLABLE | NULL = vigente |
| end_reason | VARCHAR(100) | NULLABLE | Motivo de cierre |
| created_at | TIMESTAMPTZ | NOT NULL | |

**Unique partial**: (student_id, academic_period_id) WHERE end_date IS NULL — máximo una asociación vigente por periodo
**Historial**: Registros cerrados se conservan intactos (FR-EST-008)

### StudentStateTransition

Historial de transiciones de estado del estudiante. FR-EST-005.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| student_id | UUID | FK → StudentProfile, NOT NULL | |
| from_status | VARCHAR(20) | NOT NULL | |
| to_status | VARCHAR(20) | NOT NULL | |
| reason | TEXT | NOT NULL | |
| changed_by | UUID | FK → UserAccount, NOT NULL | |
| changed_at | TIMESTAMPTZ | NOT NULL | |

### TeacherProfile

Perfil institucional de docente. FR-DOC-001.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| person_id | UUID | FK → Person, NOT NULL | Datos de identidad en Person |
| institution_id | UUID | FK → Institution, NOT NULL | |
| email | VARCHAR(254) | NULLABLE | Correo del docente |
| phone | VARCHAR(20) | NULLABLE | |
| specialty | VARCHAR(100) | NULLABLE | Especialidad o área curricular |
| status | ENUM('active','inactive','on_leave') | NOT NULL, DEFAULT 'active' | FR-DOC-004 |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | |

**Unique**: (person_id, institution_id)

### StaffProfile

Perfil de personal administrativo. FR-DOC-002.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| person_id | UUID | FK → Person, NOT NULL | Datos de identidad en Person |
| institution_id | UUID | FK → Institution, NOT NULL | |
| email | VARCHAR(254) | NULLABLE | |
| phone | VARCHAR(20) | NULLABLE | |
| position | VARCHAR(100) | NOT NULL | Función o cargo |
| status | ENUM('active','inactive','on_leave') | NOT NULL, DEFAULT 'active' | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | |

**Unique**: (person_id, institution_id)

### TeacherSectionAssignment

Asignación institucional docente ↔ sección. FR-DOC-005, FR-DOC-006.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| teacher_id | UUID | FK → TeacherProfile, NOT NULL | |
| section_id | UUID | FK → Section, NOT NULL | |
| academic_period_id | UUID | FK → AcademicPeriod, NOT NULL | |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NULLABLE | NULL = vigente |
| status | ENUM('active','finalized') | NOT NULL, DEFAULT 'active' | |
| end_reason | VARCHAR(100) | NULLABLE | |
| created_at | TIMESTAMPTZ | NOT NULL | |

**Unique partial**: (teacher_id, section_id, academic_period_id) WHERE status = 'active' — impide asignaciones duplicadas vigentes del mismo docente a la misma sección en el mismo periodo. Un docente puede tener asignaciones vigentes a múltiples secciones (FR-DOC-005).

### ParentProfile

Perfil de padre/apoderado. FR-APO-001.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| person_id | UUID | FK → Person, NOT NULL | Datos de identidad en Person |
| institution_id | UUID | FK → Institution, NOT NULL | |
| email | VARCHAR(254) | NULLABLE | |
| phone | VARCHAR(20) | NULLABLE | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| version | INT | NOT NULL, DEFAULT 1 | |

**Unique**: (person_id, institution_id)

### ParentStudentLink

Vinculación padre ↔ estudiante. FR-APO-002–008.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| parent_id | UUID | FK → ParentProfile, NOT NULL | |
| student_id | UUID | FK → StudentProfile, NOT NULL | |
| relationship_type | ENUM('father','mother','legal_guardian','other') | NOT NULL | Tipo por vínculo (FR-APO-004) |
| status | ENUM('requested','under_review','authorized','rejected','revoked') | NOT NULL, DEFAULT 'requested' | FR-APO-003 |
| requested_at | TIMESTAMPTZ | NOT NULL | |
| reviewed_at | TIMESTAMPTZ | NULLABLE | Fecha en que se inició la revisión (transición a under_review) |
| reviewed_by | UUID | FK → UserAccount, NULLABLE | Quién inició la revisión |
| resolved_at | TIMESTAMPTZ | NULLABLE | Fecha de autorización/rechazo |
| resolved_by | UUID | FK → UserAccount, NULLABLE | |
| rejection_reason | TEXT | NULLABLE | Obligatorio si status = 'rejected' |
| revoked_at | TIMESTAMPTZ | NULLABLE | |
| revoked_by | UUID | FK → UserAccount, NULLABLE | |
| revocation_reason | TEXT | NULLABLE | Obligatorio si status = 'revoked' |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

**Unique partial**: (parent_id, student_id) WHERE status NOT IN ('rejected', 'revoked') — impide vínculos duplicados en estados no terminales para el mismo par padre-estudiante. Nueva solicitud solo es posible cuando la anterior fue rechazada o revocada (FR-APO-003).
**Validación**: rejected y revoked son terminales; nueva solicitud crea nuevo registro.

### TutoringAssignment

Asignación de tutoría. FR-ROL-009.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → UserAccount, NOT NULL | Usuario con rol Tutor |
| section_id | UUID | FK → Section, NOT NULL | Grupo = sección en v1 |
| academic_period_id | UUID | FK → AcademicPeriod, NOT NULL | |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NULLABLE | NULL = vigente |
| status | ENUM('active','finalized') | NOT NULL, DEFAULT 'active' | |
| end_reason | VARCHAR(100) | NULLABLE | |
| created_at | TIMESTAMPTZ | NOT NULL | |

**Unique partial**: (section_id, academic_period_id) WHERE status = 'active' — máximo una asignación vigente por grupo y periodo (PEN-004 default)

### AuditLog

Registro de auditoría inmutable. FR-SEG-001–004.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | NULLABLE | NULL para operaciones de sistema (init) |
| operation | VARCHAR(100) | NOT NULL | Nombre semántico de la operación |
| entity_type | VARCHAR(50) | NOT NULL | Tipo de entidad afectada |
| entity_id | UUID | NULLABLE | ID de la entidad afectada |
| before_value | JSONB | NULLABLE | Solo los campos afectados por la operación (diff), no snapshot completo de la entidad |
| after_value | JSONB | NULLABLE | Solo los campos afectados por la operación (diff), no snapshot completo de la entidad |
| reason | TEXT | NULLABLE | Motivo (cuando corresponda) |
| ip_address | VARCHAR(45) | NULLABLE | |
| performed_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |

**Inmutable**: NO UPDATE, NO DELETE. Implementado con permisos de BD + trigger de protección.
**Política de sanitización**: before_value y after_value registran solo los campos modificados (diff), nunca snapshots completos. Campos excluidos siempre: password_hash, token_hash, activation_token_hash, y cualquier secreto criptográfico. Para entidades de menores (StudentProfile, StudentSectionAssociation), los datos personales no relevantes para la operación auditada (dirección, contacto de emergencia) se excluyen a menos que sean el campo modificado. Se mantiene la trazabilidad exigida por FR-SEG-001–002 registrando siempre: qué campos cambiaron, valores anterior y nuevo de esos campos, usuario, motivo y fecha.
**Index**: (entity_type, entity_id, performed_at) para consulta por entidad; (user_id, performed_at) para consulta por usuario.

### EmailDelivery

Registro de entregas de correo. FR-AUT-004, FR-AUT-010 (decisión clarificación #5).

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → UserAccount, NOT NULL | |
| email_type | ENUM('activation','recovery') | NOT NULL | |
| recipient_email | VARCHAR(254) | NOT NULL | |
| status | ENUM('pending','sent','delivered','failed') | NOT NULL, DEFAULT 'pending' | |
| retry_count | INT | NOT NULL, DEFAULT 0 | |
| max_retries | INT | NOT NULL | Configurable |
| external_id | VARCHAR(255) | NULLABLE | ID del proveedor (Resend) para verificación de idempotencia |
| token_payload_encrypted | BYTEA | NULLABLE | Token raw cifrado con AES-256-GCM usando `EMAIL_TOKEN_KEY` (variable de entorno). Permite reconstruir la URL del enlace durante reintentos sin almacenar el token en texto plano. Se establece a NULL tras consumir el token (activación/reset completado). |
| idempotency_key | VARCHAR(64) | NULLABLE | UUID generado antes de cada intento de envío. Se usa como header `Idempotency-Key` de Resend para prevenir envíos duplicados en caso de interrupción entre la aceptación del proveedor y la actualización de BD. |
| last_error | TEXT | NULLABLE | Mensaje de error del último intento fallido |
| last_attempt_at | TIMESTAMPTZ | NULLABLE | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |

---

## State Machines

### Account Status (FR-AUT-003)

```text
pending_activation ──[activate]──► active ──[deactivate]──► deactivated
                                     ▲                          │
                                     └───────[reactivate]───────┘
```

**Nota multi-perfil**: FR-DOC-007 establece independencia entre el estado del perfil y el estado de la cuenta. Desactivar un perfil docente/personal NO desactiva la cuenta: solo restringe los permisos de ese perfil (evaluados por `canPerform` contra el estado del perfil). Los demás perfiles activos conservan su acceso. La desactivación de cuenta es una operación administrativa diferenciada (`deactivateUserAccount`). Si ningún perfil activo con roles vigentes queda asociado a la persona, el sistema recomienda la desactivación al administrador sin aplicarla automáticamente. Reactivar una cuenta NO restaura permisos de perfiles inactivos.

### Student Status (FR-EST-005)

```text
active ──[withdraw]──► withdrawn
active ──[transfer]──► transferred
active ──[graduate]──► graduated

Transición a withdrawn/transferred/graduated auto-cierra asociación vigente.
```

### Teacher/Staff Status (FR-DOC-004, FR-DOC-007)

```text
active ──[deactivate]──► inactive ──[reactivate]──► active
active ──[leave]──► on_leave ──[return]──► active

Desactivar perfil: NO desactiva cuenta. canPerform evalúa estado del perfil;
  roles vinculados a perfil inactivo no otorgan permisos.
Reactivar perfil: restaura permisos contextuales del perfil. Si la cuenta
  está desactivada (por admin/seguridad), permisos solo son efectivos
  al reactivar también la cuenta (acción administrativa independiente).
```

### Parent-Student Link (FR-APO-003)

```text
requested ──[review]──► under_review ──[approve]──► authorized ──[revoke]──► revoked
                                       └──[reject]──► rejected

rejected y revoked son terminales. Nueva solicitud = nuevo registro.
```

### Academic Period (FR-INS-009)

```text
planned ──[activate]──► active ──[close]──► closed

Activar: solo si no hay otro periodo activo.
Cerrar: auto-finaliza todas las asignaciones/asociaciones vigentes.
```

---

## Key Relationships Summary

| Relationship | Cardinality | Notes |
|-------------|-------------|-------|
| Institution → EducationLevel | 1:N | |
| EducationLevel → Grade | 1:N | |
| Grade → Section | 1:N | |
| Institution → AcademicPeriod | 1:N | Máximo 1 activo |
| AcademicPeriod → SubPeriod | 1:N | Sin solapamiento |
| Institution → Person | 1:N | NULLABLE para superadmin inicial (nivel sistema) |
| Person → StudentProfile | 1:0..1 | Por institución |
| Person → TeacherProfile | 1:0..1 | Por institución |
| Person → StaffProfile | 1:0..1 | Por institución |
| Person → ParentProfile | 1:0..1 | Por institución |
| Person → UserAccount | 1:0..1 | Máximo una cuenta (FR-AUT-016) |
| UserAccount → UserRole | 1:N | Mínimo 1 vigente si cuenta activa (FR-ROL-006) |
| Role → RolePermission → Permission | N:M | |
| StudentProfile → StudentSectionAssociation | 1:N | Máximo 1 vigente por periodo |
| TeacherProfile → TeacherSectionAssignment | 1:N | |
| UserAccount → TutoringAssignment | 1:N | |
| Section → TutoringAssignment | 1:N | Máximo 1 vigente por periodo (PEN-004) |
| ParentProfile → ParentStudentLink → StudentProfile | N:M | Con ciclo de vida |

## Reglas de integridad referencial

### Política general

- **ON DELETE RESTRICT**: Todas las foreign keys usan RESTRICT por defecto. No se permite eliminación en cascada.
- **Sin eliminación física**: Las entidades con historial asociado no se eliminan; se desactivan o se marcan con estado terminal (FR-INS-005). La eliminación física solo se permite para entidades sin historial (ej. un grado recién creado sin secciones ni asociaciones).
- **Inmutabilidad de auditoría**: AuditLog no permite UPDATE ni DELETE. Implementado con REVOKE de permisos + trigger de protección.

### Constraints de BD vs validación de servicio

| Regla | Mecanismo | Justificación |
|-------|-----------|---------------|
| Unicidad documento por institución | Partial unique index (BD) | Garantía a nivel de BD, no depende del servicio |
| Un solo periodo activo por institución | Partial unique index (BD) | Restricción concurrente; el servicio la valida pero la BD la garantiza |
| Una sola institución en v1 | Validación de servicio + transacción serializable | No es constraint de BD (la tabla soporta N para futura multiinstitucionalidad, Principio VI) |
| Person.institution_id NOT NULL para no-superadmin | Validación de servicio | El campo es NULLABLE en BD para el superadmin inicial; el servicio garantiza que solo el superadmin tiene NULL |
| No secciones en niveles deshabilitados | Validación de servicio | Regla de negocio dinámica; el nivel puede habilitarse/deshabilitarse |
| Subperiodos sin solapamiento | Validación de servicio + CHECK si factible | La lógica de solapamiento es compleja para un constraint |
| Mínimo 1 rol vigente en cuenta activa (FR-ROL-006) | Validación de servicio | Involucra lógica multi-tabla (verificar antes de revocar) |
| rejection_reason obligatorio si status = 'rejected' | CHECK constraint (BD) | Regla simple, aplicable como constraint |
| revocation_reason obligatorio si status = 'revoked' | CHECK constraint (BD) | Regla simple, aplicable como constraint |

### Política de retención de auditoría

> **Decisión pendiente**: La política de retención de registros de auditoría depende de requisitos legales (Ley 29733, normativa educativa peruana) e institucionales. Debe definirse antes de la implementación. Opciones a evaluar: retención indefinida, retención por N años con archivado, o retención diferenciada por tipo de operación.

## Deferred to Future Specifications

Las siguientes entidades NO se modelan en esta feature:

- **Matrícula** (proceso operativo, estados de matrícula, prematrícula)
- **Asignación Académica** (asignaturas, carga horaria, horarios de docentes)
- **Calificaciones** (notas, evaluaciones, competencias)
- **Asistencia** (registros de asistencia, tardanzas, justificaciones)
- **Tutoría completa** (seguimiento, intervenciones, reportes)
- **Comunicados** (mensajería institucional, circulares)
- **Notificaciones** (correo masivo, WhatsApp)
- **Reportes/Dashboards** (estadísticas, indicadores)

Estas entidades se integrarán con las entidades fundamentales definidas aquí
mediante las relaciones y puntos de extensión establecidos.
