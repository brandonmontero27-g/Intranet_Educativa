# Specification Quality Checklist: Fundamentos de la Intranet Educativa

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-11-28
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- RC-001 resolved: Multiple document types (DNI, carné de extranjería,
  pasaporte, partida de nacimiento) with differentiated validation.
  Uniqueness by type+number combination.
- Revision 2 (2026-11-28): 7 adjustments applied:
  1. Student registration clearly separated from formal enrollment
  2. Teacher institutional assignment separated from academic assignment
  3. Roles marked as reference; pending permissions for future modules
  4. Document identity types preserved (RC-001)
  5. Personal data reviewed for minimization; gender categories flagged
     as PEN-001
  6. Academic periods limited to basic configuration
  7. Cross-references to excluded modules clarified throughout
- Revision 3 (2026-11-28): 6 observations applied:
  1. Account vs profile/expediente conceptual separation — US-3
     rewritten, FR-AUT-015 and FR-AUT-016 added, Usuario entity updated
  2. Academic period dependency for teacher section assignment — US-6
     dependency note, FR-DOC-005 dependency clause added
  3. Student-section association history — FR-EST-004 expanded with
     period, dates, motivo; FR-EST-007 close-then-create rule;
     FR-EST-008 complete history preservation
  4. Generic authentication error messages — US-2 scenario 3 fixed,
     FR-AUT-005 expanded to cover all failure scenarios identically
  5. Docente profile state vs account state — FR-DOC-007 rewritten with
     inactivo→deactivate, licencia→restrict, reactivation rules
  6. Complementary items — PEN-001 optional until decision, NFR-006
     metrics deferred to PLAN, SC-010 concurrency deferred to PLAN,
     edge cases for association without period and docente deactivation
- Revision 4 (2026-11-28): 6 adjustments applied:
  1. Entidad Persona incorporada — FR-AUT-015 reestructurado con modelo
     de tres niveles (Persona → Perfiles + Cuenta), Key Entities
     actualizado con Persona como entidad raíz, perfiles actualizados
  2. Unicidad de documentos a nivel de persona — FR-AUT-017 (nuevo),
     FR-EST-003, FR-DOC-003 y FR-APO-001 referenciando unicidad
     transversal; RC-001 impacto actualizado
  3. Padres y cuentas diferenciados — FR-APO-001 cambiado de "registrar
     cuentas" a "registrar perfil"; US-7 narrativa y escenario 1
     corregidos para separar perfil de cuenta
  4. Asignación de tutores — FR-ROL-009 (nuevo) define asignación
     mínima de tutoría a grupo, independiente de FR-DOC-005; US-4
     narrativa actualizada; Key Entity Asignación de Tutoría añadida
  5. Periodos académicos unificados — FR-EST-004 y FR-DOC-005 ahora
     requieren periodo "activo" (FR-INS-009); edge cases y
     dependencias alineados
  6. Historial docente completado — FR-DOC-005 con campos completos
     (fecha inicio/fin, estado, motivo), patrón cierre-y-creación;
     FR-DOC-006 con historial inmutable; US-6 escenario 4 actualizado
- Revision 5 (2026-11-28): 8 observations applied + coherence review:
  1. Inicialización superadmin — FR-AUT-018 (nuevo): mecanismo seguro de
     inicialización del primer superadministrador, deshabilitación
     permanente post-uso; US-1 prerrequisito añadido; FR-AUT-001
     excepción documentada
  2. Actualización de documento de Persona — FR-AUT-019 (nuevo): reglas
     centralizadas para cambio de tipo+número de documento, conservación
     de perfiles/cuenta/vinculaciones, conflicto cross-persona;
     FR-EST-003 referenciando FR-AUT-019
  3. Vinculación padre-estudiante expandida — FR-APO-001: tipo de
     relación familiar movido a vinculación (FR-APO-004); FR-APO-003:
     ciclo de vida completo con estado revocada como terminal;
     FR-APO-004: tipo de relación por vínculo, campos de revocación,
     preservación de historial; Key Entity Vinculación actualizada
  4. Asignación de tutoría precisada — FR-ROL-009: grupo = sección en v1,
     múltiples grupos por tutor, prevención de duplicados, campos
     completos (estado vigente/finalizada, motivo), PEN-004 creado;
     Key Entity Asignación de Tutoría actualizada
  5. Auditoría completada — FR-SEG-001: lista explícita y exhaustiva de
     operaciones auditables con referencias cruzadas a requisitos
  6. Periodos y subperiodos — FR-INS-008: fechas de subperiodos
     contenidas en periodo padre; FR-INS-009: cierre automático de
     asignaciones/asociaciones vigentes al cerrar periodo; US-8
     escenario 4 alineado con FR-INS-009
  7. Conservación de registros — FR-INS-005: prohibición de eliminación
     física de estructuras con historial, desactivación/archivado como
     alternativa
  8. Reactivación coherente — FR-DOC-007: distinción entre desactivación
     automática (por perfil) y desactivación independiente (administrativa/
     seguridad); reactivación de cuenta solo si fue consecuencia del
     perfil
  9. Coherencia general: US-6 dependencia corregida ("activo" en lugar de
     "configurado"); PEN-004 impacto corregido a FR-ROL-009; 7 nuevos
     edge cases añadidos; cross-references verificadas
- Revision 6 (2026-11-28): 5 consistency adjustments:
  1. Tutoría — FR-ROL-009: precisión de que restricción por defecto
     aplica a asignaciones vigentes; asignaciones finalizadas no son
     duplicado. PEN-004: restricción por defecto = máximo un tutor
     vigente por grupo y periodo
  2. Cuentas y roles — FR-ROL-006: diferenciación explícita entre
     cuentas activas y pendientes de activación; regla de al menos un
     rol aplica solo a cuentas activas; registro de persona/perfiles no
     requiere cuenta ni roles
  3. Asociaciones por periodo — FR-EST-004: nuevo periodo no copia ni
     transfiere asociaciones automáticamente; FR-EST-008: historial
     vinculado a periodo específico, no reasignable
  4. Edge case docente — armonizado con FR-DOC-007: registrar causa de
     desactivación automática para distinguirla de administrativa
  5. Personal administrativo — PEN-005 (nuevo): asignación institucional
     específica pendiente de definición; Key Entity actualizada
- Revision 7 (2026-11-28): 4 final corrections:
  1. Unicidad de tutores por grupo — FR-ROL-009: restricción reformulada
     como máximo una asignación vigente POR GRUPO (no por tutor),
     independiente de la identidad del tutor; PEN-004 y edge case
     alineados
  2. Centralización de datos personales — FR-AUT-015: datos compartidos
     explícitamente listados (nombres, apellidos, documento, fecha
     nacimiento); FR-EST-001, FR-DOC-001, FR-DOC-002, FR-APO-001:
     reformulados para indicar que datos de identidad pertenecen a
     Persona y perfiles registran solo atributos específicos; Key
     Entities Persona, Estudiante, Docente actualizadas
  3. SC-007 reformulado — mide prevención de personas duplicadas; la
     vinculación legítima de un nuevo perfil a persona existente no es
     duplicado
  4. SC-003 precisado — precondición explícita de estructura académica
     configurada y periodo activo
- Revision 8 (2026-11-28): 3 targeted corrections:
  1. Periodo académico activo en escenarios de aceptación — US-5
     escenario 2: precondición de periodo activo explícita, referencia a
     FR-EST-004; US-6 escenario 2: precondición de periodo activo
     explícita, referencia a FR-DOC-005
  2. Motivo obligatorio de rechazo — FR-APO-004: "motivo en caso de
     rechazo" reformulado como "motivo (obligatorio en caso de rechazo)"
  3. Diferenciación roles/perfiles — FR-ROL-001: reformulado como "roles
     de autorización" con distinción explícita respecto a los perfiles
     institucionales de FR-AUT-015
- Clarification session (2026-11-28): 5 questions asked and resolved:
  1. FR-ROL-006 disambiguated — revocación del último rol de cuenta
     activa: rechazar la operación (no desactivar automáticamente)
  2. FR-EST-005 precisado — cambio de estado a retirado/trasladado/
     egresado cierra automáticamente la asociación vigente a sección
  3. Importación masiva diferida — registro individual suficiente en
     esta especificación; importación masiva a matrícula operativa
  4. Capacidad de sección diferida — sin límite máximo de estudiantes
     por sección en esta versión; a definir en matrícula operativa
  5. Entrega de correo — reintento automático configurable + reenvío
     manual por administrador (activación) o nuevo enlace por usuario
     (recuperación); FR-AUT-004 y FR-AUT-010 actualizados
- 5 pending clarifications (PEN-001 through PEN-005) remain as
  non-blocking items for future resolution.
- All 16 checklist items pass validation.
- Specification is ready for `/speckit-plan`.
