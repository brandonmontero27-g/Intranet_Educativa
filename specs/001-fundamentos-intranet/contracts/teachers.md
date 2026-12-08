# Contract: Teachers, Staff & Assignments

**Module**: teachers, tutoring | **Refs**: FR-DOC-001–007, FR-ROL-009

## Teacher Profile

### createTeacherProfile

FR-DOC-001, FR-DOC-003.

- **Input**: `{ personId, institutionId, email?, phone?, specialty? }`
- **Validation**: Persona existe; no tiene perfil docente en esta institución.
- **Output**: `{ success: true, teacherId }`.
- **Behavior**: Si tipo+número documento ya existe como otra persona, vincula a persona existente (FR-AUT-017).
- **Auth**: Administrador autorizado.

### changeTeacherStatus

FR-DOC-004, FR-DOC-007.

- **Input**: `{ teacherId, newStatus: 'inactive' | 'on_leave' | 'active', reason }`
- **Validation**: Transición válida según máquina de estados.
- **Output**: `{ success: true, noActiveProfiles?: boolean }`.
- **Behavior**: **Transaccional.**
  - → inactive: registra cambio de estado del perfil. NO desactiva la cuenta ni invalida sesiones. `canPerform` evalúa el estado del perfil como condición necesaria: los roles vinculados a este perfil dejan de otorgar permisos (FR-DOC-007). Si tras el cambio ningún perfil activo con roles vigentes queda asociado a la persona, retorna `noActiveProfiles: true` como recomendación al administrador para desactivar la cuenta explícitamente.
  - → on_leave: mantiene cuenta activa, restringe permisos operativos del perfil.
  - → active (desde inactive): restaura permisos contextuales del perfil. Si la cuenta está desactivada, los permisos solo serán efectivos al reactivar también la cuenta (acción administrativa independiente).
  Si algún paso falla, todos los cambios se revierten. Auditoría: audit.log(tx).
- **Auth**: Administrador autorizado.

## Staff Profile

### createStaffProfile

FR-DOC-002.

- **Input**: `{ personId, institutionId, email?, phone?, position }`
- **Validation**: Persona existe; no tiene perfil de personal en esta institución; cargo no vacío.
- **Output**: `{ success: true, staffId }`.
- **Auth**: Administrador autorizado.

### changeStaffStatus

FR-DOC-004.

- **Input**: `{ staffId, newStatus, reason }`
- **Output**: `{ success: true, noActiveProfiles?: boolean }`.
- **Behavior**: **Transaccional.** Mismo comportamiento que changeTeacherStatus respecto a estado de perfil, permisos contextuales y recomendación de desactivación de cuenta (FR-DOC-007). Auditoría: audit.log(tx). Si algún paso falla, todos los cambios se revierten.
- **Auth**: Administrador autorizado.

## Teacher Section Assignment

### assignTeacherToSection

FR-DOC-005.

- **Pre**: Periodo académico activo existe.
- **Input**: `{ teacherId, sectionId }`
- **Validation**: Docente activo; sección activa; periodo activo; docente y sección pertenecen a la misma institución.
- **Output**: `{ success: true, assignmentId }` o `{ success: false, error: 'NO_ACTIVE_PERIOD' | 'TEACHER_NOT_ACTIVE' | 'INSTITUTION_MISMATCH' }`.
- **Auth**: Administrador autorizado.

### reassignTeacherSection

FR-DOC-005, FR-DOC-006.

- **Input**: `{ teacherId, currentSectionId, newSectionId, reason }`
- **Validation**: Asignación vigente existe; nueva sección válida y pertenece a la misma institución que el docente; motivo no vacío.
- **Output**: `{ success: true }`.
- **Behavior**: **Transaccional.** Cierra asignación anterior (fecha fin, motivo, estado finalizada) y crea nueva. Historial conservado (FR-DOC-006). Auditoría. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Administrador autorizado.

### removeTeacherFromSection

FR-DOC-005.

- **Input**: `{ teacherId, sectionId, reason }`
- **Output**: `{ success: true }`.
- **Behavior**: Finaliza asignación vigente sin crear nueva.
- **Auth**: Administrador autorizado.

## Tutoring Assignment

### assignTutor

FR-ROL-009.

- **Pre**: Periodo académico activo existe. Usuario tiene rol Tutor.
- **Input**: `{ userId, sectionId }`
- **Validation**: Usuario tiene rol Tutor; sección válida; periodo activo; NO existe asignación vigente en ese grupo+periodo (PEN-004 default).
- **Output**: `{ success: true, assignmentId }` o `{ success: false, error: 'GROUP_HAS_ACTIVE_TUTOR' | 'NO_ACTIVE_PERIOD' | 'NOT_TUTOR_ROLE' }`.
- **Auth**: Administrador autorizado.

### reassignTutor

FR-ROL-009.

- **Input**: `{ sectionId, newUserId, reason }`
- **Validation**: Existe asignación vigente en el grupo; nuevo usuario tiene rol Tutor; motivo no vacío.
- **Output**: `{ success: true }`.
- **Behavior**: **Transaccional.** Finaliza asignación anterior y crea nueva. Historial conservado. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Administrador autorizado.

### removeTutor

FR-ROL-009.

- **Input**: `{ sectionId, reason }`
- **Output**: `{ success: true }`.
- **Behavior**: Finaliza asignación vigente sin crear nueva.
- **Auth**: Administrador autorizado.
