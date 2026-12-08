# Contract: Institutional Management

**Module**: institution, academic-periods | **Refs**: FR-INS-001–010

## Institution

### createInstitution

FR-INS-001.

- **Input**: `{ name, modularCode?, address, phones, email, logoUrl? }`
- **Validation**: Nombre no vacío; email válido; al menos un teléfono. **V1: rechaza si ya existe al menos una institución** (transacción serializable para evitar creación simultánea por solicitudes concurrentes). No introduce multitenancy (Principio VI).
- **Output**: `{ success: true, institutionId }` o `{ success: false, error: 'INSTITUTION_ALREADY_EXISTS' }`.
- **Auth**: Superadministrador.

### updateInstitution

FR-INS-006.

- **Input**: `{ institutionId, name?, modularCode?, address?, phones?, email?, logoUrl?, version }`
- **Validation**: version match (bloqueo optimista); campos válidos.
- **Output**: `{ success: true }` o `{ success: false, error: 'VERSION_CONFLICT' | ... }`
- **Side effects**: Cambios a nombre/código modular → auditoría (FR-INS-006).
- **Auth**: Superadministrador, Director.

## Education Levels

### setEducationLevels

FR-INS-002.

- **Input**: `{ institutionId, levels: [{ name, isEnabled, displayOrder }] }`
- **Validation**: Nombres válidos (inicial/primaria/secundaria); no duplicados.
- **Output**: `{ success: true }`.
- **Behavior**: Habilita o deshabilita niveles. Deshabilitar impide crear secciones en grados de ese nivel.
- **Auth**: Superadministrador, Director.

## Grades

### createGrade

FR-INS-003.

- **Input**: `{ educationLevelId, name, displayOrder }`
- **Validation**: Nivel habilitado; nombre único en el nivel.
- **Output**: `{ success: true, gradeId }` o `{ success: false, error: 'DUPLICATE_GRADE' | 'LEVEL_DISABLED' }`.
- **Auth**: Superadministrador, Administrador institucional.

### deactivateGrade

FR-INS-005.

- **Input**: `{ gradeId }`
- **Validation**: Si tiene historial asociado → solo desactivar; si no tiene historial → eliminación permitida.
- **Output**: `{ success: true }` o `{ success: false, error: 'HAS_HISTORY' }`.
- **Auth**: Superadministrador.

## Sections

### createSection

FR-INS-004.

- **Input**: `{ gradeId, name }`
- **Validation**: Grado existe y pertenece a nivel habilitado; nombre único en el grado.
- **Output**: `{ success: true, sectionId }` o `{ success: false, error: 'DUPLICATE_SECTION' | 'LEVEL_DISABLED' }`.
- **Auth**: Superadministrador, Administrador institucional.

## Academic Periods

### createAcademicPeriod

FR-INS-007.

- **Input**: `{ institutionId, name, startDate, endDate }`
- **Validation**: endDate > startDate; nombre válido.
- **Output**: `{ success: true, periodId }`.
- **Auth**: Superadministrador, Director, Administrador institucional.

### activateAcademicPeriod

FR-INS-009.

- **Input**: `{ periodId }`
- **Validation**: No existe otro periodo activo.
- **Output**: `{ success: true }` o `{ success: false, error: 'ANOTHER_PERIOD_ACTIVE' }`.
- **Auth**: Superadministrador, Director.

### closeAcademicPeriod

FR-INS-009.

- **Input**: `{ periodId }`
- **Validation**: Periodo está activo.
- **Output**: `{ success: true, finalized: { studentAssociations, teacherAssignments, tutoringAssignments } }`.
- **Behavior**: **Transaccional.** Auto-finaliza todas las asignaciones y asociaciones vigentes del periodo (StudentSectionAssociation, TeacherSectionAssignment, TutoringAssignment). Registra fecha de cierre y motivo "cierre de periodo académico". Auditoría. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Superadministrador, Director.

### createSubPeriod

FR-INS-008.

- **Input**: `{ academicPeriodId, name, startDate, endDate, displayOrder }`
- **Validation**: Fechas dentro del periodo padre; sin solapamiento con otros subperiodos.
- **Output**: `{ success: true, subPeriodId }` o `{ success: false, error: 'OVERLAP' | 'OUT_OF_RANGE' }`.
- **Auth**: Superadministrador, Director, Administrador institucional.
