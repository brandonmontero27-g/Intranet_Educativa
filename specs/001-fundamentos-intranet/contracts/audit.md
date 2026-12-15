# Contract: Audit Log

**Module**: audit | **Refs**: FR-SEG-001–008

## Audit Operations

### log (internal)

FR-SEG-001, FR-SEG-002.

- **Input**: `{ userId?, operation, entityType, entityId?, beforeValue?, afterValue?, reason?, ipAddress?, tx?: PrismaTransactionClient }`
- **Validation**: operation y entityType no vacíos.
- **Output**: `{ auditId }`.
- **Behavior**: Inserta registro inmutable. No permite UPDATE ni DELETE (FR-SEG-003). Cuando recibe `tx` (cliente de transacción Prisma), usa ese cliente para insertar el registro dentro de la misma transacción que la mutación de negocio, garantizando atomicidad: si la transacción falla, el registro de auditoría también se revierte. Cuando `tx` no se proporciona, usa el Prisma Client global (para operaciones no transaccionales).
- **Auth**: Sistema interno (invocado por módulos de dominio, no expuesto a UI como operación de escritura).

### queryAuditLog

FR-SEG-004.

- **Input**: `{ filters: { entityType?, entityId?, userId?, dateFrom?, dateTo?, operation? }, pagination: { page, pageSize } }`
- **Output**: `{ entries: [{ id, userId, userName, operation, entityType, entityId, beforeValue, afterValue, reason, ipAddress, performedAt }], total, page }`.
- **Behavior**: Solo lectura. Acceso restringido. Los campos `beforeValue` y `afterValue` retornados ya están sanitizados (excluyen secretos criptográficos y aplican minimización para datos de menores, según política de sanitización de data-model.md).
- **Auth**: Superadministrador, Director, Administrador institucional con permiso explícito (FR-SEG-004).
- **Límites**: `pageSize` máximo configurable (default: 50, máximo: 200) para evitar consultas excesivas.

### Retención

> **Decisión pendiente**: La política de retención de registros de auditoría no está definida y depende de requisitos legales (Ley 29733, normativa educativa peruana) e institucionales. Debe resolverse antes de la implementación. Los registros son inmutables; cualquier política de retención implicaría archivado o particionamiento, nunca eliminación directa.

## Auditable Operations Registry

Referencia completa de operaciones auditables (FR-SEG-001):

| Operación | Módulo | Requisito |
|-----------|--------|-----------|
| system.initialize | auth | FR-AUT-018 |
| account.create | auth | FR-AUT-001 |
| account.activate | auth | FR-AUT-004 |
| account.deactivate | auth | FR-AUT-003 |
| account.reactivate | auth | FR-AUT-003 |
| account.password_reset | auth | FR-AUT-010 |
| person.document_update | identity | FR-AUT-019 |
| role.assign | authorization | FR-ROL-005 |
| role.revoke | authorization | FR-ROL-005 |
| teacher.section_assign | teachers | FR-DOC-005 |
| teacher.section_reassign | teachers | FR-DOC-005 |
| teacher.section_remove | teachers | FR-DOC-005 |
| teacher.status_change | teachers | FR-DOC-004 |
| staff.status_change | teachers | FR-DOC-004 |
| tutoring.assign | tutoring | FR-ROL-009 |
| tutoring.reassign | tutoring | FR-ROL-009 |
| tutoring.remove | tutoring | FR-ROL-009 |
| parent_link.request | parents | FR-APO-003 |
| parent_link.review | parents | FR-APO-003 |
| parent_link.approve | parents | FR-APO-003 |
| parent_link.reject | parents | FR-APO-003 |
| parent_link.revoke | parents | FR-APO-008 |
| student.create | students | FR-EST-001 |
| student.update | students | FR-EST-001 |
| student.associate_section | students | FR-EST-004 |
| student.reassign_section | students | FR-EST-007 |
| student.status_change | students | FR-EST-005 |
| institution.update_identity | institution | FR-INS-006 |
| period.activate | academic-periods | FR-INS-009 |
| period.close | academic-periods | FR-INS-009 |
