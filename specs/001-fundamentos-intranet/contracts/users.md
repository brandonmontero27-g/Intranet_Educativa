# Contract: User Accounts, Roles & Permissions

**Module**: identity, auth, authorization | **Refs**: FR-AUT-001–019, FR-ROL-001–009

## Person Management

### createPerson

FR-AUT-015, FR-AUT-017.

- **Input**: `{ institutionId, firstNames, lastNames, documentType, documentNumber, birthDate }`
- **Validation**: Documento válido según tipo (PEN-002); combinación tipo+número única en institución.
- **Output**: `{ success: true, personId }` o `{ success: false, error: 'DUPLICATE_DOCUMENT' }`.
- **Behavior**: Si tipo+número ya existe → retorna persona existente (para vincular nuevo perfil). No crea duplicados.
- **Auth**: Administrador autorizado.

### updatePersonDocument

FR-AUT-019.

- **Input**: `{ personId, newDocumentType, newDocumentNumber, reason, version }`
- **Validation**: Nuevo tipo+número no existe en otra persona; version match.
- **Output**: `{ success: true }` o `{ success: false, error: 'DOCUMENT_CONFLICT' | 'VERSION_CONFLICT' }`.
- **Side effects**: Conserva perfiles, cuenta, vinculaciones. Auditoría completa (anterior + nuevo + motivo).
- **Auth**: Administrador autorizado.

## User Accounts

### createUserAccount

FR-AUT-001, FR-AUT-002, FR-AUT-004.

- **Input**: `{ personId, email, roleIds[] }`
- **Validation**: Persona existe y no tiene cuenta; email único; al menos un rol.
- **Output**: `{ success: true, userId }` o `{ success: false, error: 'PERSON_HAS_ACCOUNT' | 'EMAIL_EXISTS' }`.
- **Side effects**: Cuenta en estado pending_activation. Envía correo de activación con reintentos (FR-AUT-004). Auditoría.
- **Auth**: Administrador autorizado.

### deactivateUserAccount

FR-AUT-003, FR-AUT-014.

- **Input**: `{ userId, reason }`
- **Validation**: No es el último superadministrador (FR-AUT-014); usuario existe.
- **Output**: `{ success: true }` o `{ success: false, error: 'LAST_SUPERADMIN' }`.
- **Side effects**: **Transaccional.** Estado → deactivated; invalida sesiones; registra motivo (admin/security). La desactivación de cuenta es siempre una operación administrativa explícita; no se ejecuta automáticamente al cambiar el estado de un perfil (FR-DOC-007). audit.log(tx).
- **Auth**: Administrador autorizado.

### reactivateUserAccount

FR-AUT-003.

- **Input**: `{ userId }`
- **Validation**: Cuenta en estado deactivated.
- **Output**: `{ success: true }`.
- **Side effects**: Estado → active. Auditoría.
- **Auth**: Administrador autorizado.

## Roles

### assignRole

FR-ROL-002, FR-ROL-005.

- **Input**: `{ userId, roleId }`
- **Validation**: Usuario existe; rol existe; no duplica rol vigente.
- **Output**: `{ success: true }` o `{ success: false, error: 'ROLE_ALREADY_ASSIGNED' }`.
- **Side effects**: Auditoría con roles anteriores y nuevos.
- **Auth**: Administrador autorizado.

### revokeRole

FR-ROL-002, FR-ROL-005, FR-ROL-006.

- **Input**: `{ userId, roleId }`
- **Validation**: Rol vigente asignado; NO es el último rol de cuenta activa (FR-ROL-006).
- **Output**: `{ success: true }` o `{ success: false, error: 'LAST_ROLE_ACTIVE_ACCOUNT' }`.
- **Side effects**: Marca UserRole con revoked_at/revoked_by. Auditoría.
- **Auth**: Administrador autorizado.

## Permissions (consulta)

### getUserEffectivePermissions

FR-ROL-003, FR-ROL-004.

- **Input**: `{ userId, context: { sectionId?, studentId?, periodId? } }`
- **Output**: `{ permissions: string[], contextualAccess: { sections, students } }`.
- **Behavior**: Evalúa roles vigentes del usuario y sus restricciones contextuales. No unión simple de permisos.
- **Auth**: Sistema interno (no expuesta directamente a UI).

### canPerform

FR-ROL-003, FR-ROL-004, FR-ROL-008.

- **Input**: `{ userId, action, resourceId?, context? }`
- **Output**: `{ allowed: boolean, grantingRole?: string, reason?: string }`.
- **Behavior**: Función de autorización contextual descrita en ADR-006. Cuando `allowed = true`, `grantingRole` identifica el rol que concedió el acceso (ej. `"docente"`, `"padre"`). Esto permite al código invocante seleccionar la proyección de datos adecuada al rol autorizante (ej. vista de docente vs. vista de padre). Si múltiples roles conceden acceso, retorna el de mayor nivel de detalle para la operación solicitada.
- **Auth**: Sistema interno.
