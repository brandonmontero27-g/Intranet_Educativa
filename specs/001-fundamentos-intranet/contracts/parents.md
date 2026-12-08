# Contract: Parents & Student Links

**Module**: parents | **Refs**: FR-APO-001–009

## Parent Profile

### createParentProfile

FR-APO-001.

- **Input**: `{ personId, institutionId, email?, phone? }`
- **Validation**: Persona existe; no tiene perfil de padre en esta institución.
- **Output**: `{ success: true, parentId }`.
- **Behavior**: Si tipo+número documento ya existe como otra persona, vincula a persona existente (FR-AUT-017). El tipo de relación familiar se define por vinculación (FR-APO-004), no en el perfil.
- **Auth**: Administrador autorizado.

## Parent-Student Link

### requestLink

FR-APO-002, FR-APO-003, FR-APO-004.

- **Input**: `{ parentId, studentId, relationshipType: 'father' | 'mother' | 'legal_guardian' | 'other' }`
- **Validation**: Padre y estudiante existen y pertenecen a la misma institución (ParentProfile.institution_id = StudentProfile.institution_id); tipo de relación válido.
- **Output**: `{ success: true, linkId, status: 'requested' }`.
- **Behavior**: Crea vinculación en estado 'requested'. No activa acceso. Auditoría.
- **Auth**: Administrador autorizado.

### reviewLink

FR-APO-003.

- **Input**: `{ linkId }`
- **Validation**: Link en estado 'requested'.
- **Output**: `{ success: true, status: 'under_review' }`.
- **Behavior**: Transición a 'under_review'. Registra `reviewed_at` (timestamp actual) y `reviewed_by` (usuario que inicia la revisión) en el vínculo. Auditoría.
- **Auth**: Personal autorizado para verificación.

### approveLink

FR-APO-003.

- **Input**: `{ linkId }`
- **Validation**: Link en estado 'under_review'.
- **Output**: `{ success: true, status: 'authorized' }`.
- **Behavior**: Transición a 'authorized'. El padre ahora puede consultar información del estudiante vinculado. Auditoría.
- **Auth**: Personal autorizado para verificación.

### rejectLink

FR-APO-003, FR-APO-004.

- **Input**: `{ linkId, reason }`
- **Validation**: Link en estado 'under_review'; motivo obligatorio.
- **Output**: `{ success: true, status: 'rejected' }`.
- **Behavior**: Estado terminal. Para nueva solicitud → crear nuevo link. Auditoría.
- **Auth**: Personal autorizado para verificación.

### revokeLink

FR-APO-008.

- **Input**: `{ linkId, reason }`
- **Validation**: Link en estado 'authorized'; motivo obligatorio.
- **Output**: `{ success: true, status: 'revoked' }`.
- **Behavior**: Restricción inmediata del acceso del padre a información del estudiante. No afecta otros vínculos del mismo padre (FR-APO-008). Estado terminal. Auditoría.
- **Auth**: Administrador autorizado.

## Parent Portal (consulta)

### getLinkedStudents

FR-APO-005, FR-APO-006.

- **Input**: Sesión del padre autenticado.
- **Output**: `{ students: [{ id, code, name, grade, section, status }] }`.
- **Behavior**: Retorna solo estudiantes con vínculo en estado 'authorized'. Minimización de datos.
- **Auth**: Padre autenticado (solo sus vínculos).

### getStudentInfoForParent

FR-APO-006, FR-APO-009.

- **Input**: `{ studentId }` (desde sesión del padre).
- **Validation**: Vínculo autorizado existe entre el padre y el estudiante.
- **Output**: `{ student: { basicInfo, section, educationLevel } }` o `{ success: false, error: 'ACCESS_DENIED' }`.
- **Behavior**: Solo información básica en esta feature. Información de matrícula, calificaciones, asistencia se agregará en especificaciones posteriores. FR-APO-007: no se permite acceso por DNI o código.
- **Auth**: Padre autenticado con vínculo autorizado al estudiante.
