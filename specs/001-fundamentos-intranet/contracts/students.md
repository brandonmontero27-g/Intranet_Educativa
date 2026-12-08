# Contract: Student Management

**Module**: students | **Refs**: FR-EST-001–009

## Student Profile

### createStudentProfile

FR-EST-001, FR-EST-002, FR-EST-003.

- **Input**: `{ personId, institutionId, gender?, address?, emergencyContact: { name, relation, phone } }`
- **Validation**: Persona existe; no tiene perfil de estudiante en esta institución; contacto de emergencia completo.
- **Output**: `{ success: true, studentId, studentCode }` (código generado automáticamente).
- **Behavior**: Si la persona no existe, se crea previamente vía `createPerson`. Si tipo+número de documento ya existe como otra persona, vincula perfil a persona existente (FR-AUT-017).
- **Auth**: Administrador autorizado.

### updateStudentProfile

FR-EST-001.

- **Input**: `{ studentId, gender?, address?, emergencyContact?, version }`
- **Validation**: version match; campos válidos.
- **Output**: `{ success: true }` o `{ success: false, error: 'VERSION_CONFLICT' }`.
- **Auth**: Administrador autorizado.

### changeStudentStatus

FR-EST-005.

- **Input**: `{ studentId, newStatus: 'withdrawn' | 'transferred' | 'graduated', reason }`
- **Validation**: Estudiante en estado activo; motivo no vacío.
- **Output**: `{ success: true, closedAssociation?: { sectionName, closedAt } }`.
- **Behavior**: **Transaccional.** Cambia estado; si tiene asociación vigente a sección → la cierra automáticamente con fecha de transición y motivo (FR-EST-005, clarificación #2). Registra transición en StudentStateTransition. Auditoría. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Administrador autorizado.

## Section Association

### associateStudentToSection

FR-EST-004.

- **Pre**: Periodo académico activo existe (FR-INS-009).
- **Input**: `{ studentId, sectionId }`
- **Validation**: Estudiante activo; sección activa; periodo activo existe; no tiene asociación vigente en el periodo.
- **Output**: `{ success: true, associationId }` o `{ success: false, error: 'NO_ACTIVE_PERIOD' | 'ALREADY_ASSOCIATED' | 'STUDENT_NOT_ACTIVE' }`.
- **Auth**: Administrador autorizado.

### reassignStudentSection

FR-EST-007.

- **Input**: `{ studentId, newSectionId, reason }`
- **Validation**: Estudiante tiene asociación vigente; nueva sección válida; periodo activo; motivo no vacío.
- **Output**: `{ success: true }`.
- **Behavior**: **Transaccional.** Cierra asociación anterior (fecha de finalización, motivo) y crea nueva. Historial conservado (FR-EST-008). Auditoría. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Administrador autorizado.

## Student Query

### listStudentsBySection

FR-EST-006, FR-EST-009.

- **Input**: `{ sectionId, periodId? }`
- **Output**: `{ students: [{ id, code, name, status }] }`.
- **Behavior**: Aplica restricción contextual: docente solo ve secciones asignadas; padre no tiene acceso a esta operación. Minimización de datos según rol.
- **Auth**: Según rol contextual (FR-ROL-008).

### getStudentProfile

FR-EST-006.

- **Input**: `{ studentId }`
- **Output**: `{ student: { id, code, person, status, currentSection?, history } }`.
- **Behavior**: Verifica acceso contextual (docente de la sección, padre vinculado, administrador). Campos visibles según rol.
- **Auth**: Según rol contextual.

### searchStudents

FR-EST-009.

- **Input**: `{ query, filters? }`
- **Output**: `{ results: [...] }`.
- **Behavior**: Docente: solo busca en secciones asignadas. Padre: NO puede buscar (solo ve vinculados). Admin: busca en toda la institución.
- **Auth**: Según rol contextual.
