# Tasks: Fundamentos de la Intranet Educativa

**Input**: Design documents from `/specs/001-fundamentos-intranet/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Included — distributed across all user story phases (unit, integration, E2E). Cross-cutting tests in Polish phase. Test infrastructure in Setup and Foundational phases. Covers: concurrency, referential integrity, contextual authorization, FR-DOC-007, unique token consumption, email idempotency, transactional audit, data isolation/minimization, performance NFR-006/SC-010.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story. Validators and types precede services within each phase. US-8 (academic periods) is repositioned before US-5/US-6 to satisfy the technical dependency on active periods for section associations/assignments.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks within the same parallel group)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single project**: `src/` at repository root
- Prisma schema: `src/prisma/schema.prisma`
- Domain modules: `src/modules/<module>/services/`, `src/modules/<module>/validators/`, `src/modules/<module>/types.ts`
- Pages: `src/app/(auth)/`, `src/app/(dashboard)/`
- Infrastructure: `src/lib/`
- UI components: `src/components/`
- Tests: `tests/unit/`, `tests/integration/`, `tests/e2e/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, tooling, test framework configuration, and basic structure

- [X] T001 Create Next.js 15 project with TypeScript 5.6+, React 19, TailwindCSS 4 per plan.md Technical Context
- [X] T002 [P] Configure ESLint (strict mode, no `any`), Prettier, and tsconfig (`strict: true`) per plan.md Naming Conventions
- [X] T003 [P] Create module directory structure per plan.md Project Structure: `src/modules/` (institution, identity, auth, authorization, students, teachers, parents, academic-periods, tutoring, audit), `src/lib/` (db, security, email, actions, errors, utils), `src/components/` (ui, layout, forms), `src/types/`, `tests/` (unit, integration, e2e)
- [X] T004 [P] Setup Docker Compose for PostgreSQL 16 development environment per plan.md Storage
- [X] T005 [P] Create `.env.example` with all required environment variables per research.md: `DATABASE_URL`, `SESSION_SECRET`, `INIT_SECRET`, `EMAIL_TOKEN_KEY`, `RESEND_API_KEY`, `BASE_URL`
- [X] T006 Initialize Prisma ORM 6 with PostgreSQL provider in src/prisma/schema.prisma and configure `prisma` scripts in package.json
- [X] T007 [P] Configure Vitest (unit + integration), Testing Library (component tests), and Playwright (E2E) in project; install dependencies; create base config files per plan.md Primary Dependencies and Constitution Principle VIII

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented — includes basic authorization, test infrastructure, and DB constraint verification

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T008 Define complete Prisma schema with all entities from `data-model.md` in src/prisma/schema.prisma — implements all 20+ entities (Institution, EducationLevel, Grade, Section, AcademicPeriod, SubPeriod, Person, UserAccount, Session, PasswordResetToken, LoginAttempt, Role, Permission, RolePermission, UserRole, StudentProfile, StudentSectionAssociation, StudentStateTransition, TeacherProfile, StaffProfile, TeacherSectionAssignment, ParentProfile, ParentStudentLink, TutoringAssignment, AuditLog, EmailDelivery) with their field types, constraints, and enum types as canonically defined in `data-model.md`
- [X] T009 Generate and apply initial Prisma migration with custom SQL migration file for constraints Prisma cannot represent natively: (a) partial unique indexes per `data-model.md` — Person(`institution_id`, `document_type`, `document_number`) WHERE `institution_id` IS NOT NULL, UserRole(`user_id`, `role_id`) WHERE `revoked_at` IS NULL, StudentSectionAssociation(`student_id`, `academic_period_id`) WHERE `end_date` IS NULL, TeacherSectionAssignment(`teacher_id`, `section_id`, `academic_period_id`) WHERE `status` = 'active', TutoringAssignment(`section_id`, `academic_period_id`) WHERE `status` = 'active', AcademicPeriod(`institution_id`) WHERE `status` = 'active', ParentStudentLink(`parent_id`, `student_id`) WHERE `status` NOT IN ('rejected','revoked'); (b) CHECK constraints — AcademicPeriod(`end_date` > `start_date`), SubPeriod dates within parent period; (c) AuditLog immutability — CREATE TRIGGER + REVOKE UPDATE, DELETE on AuditLog; (d) verify migration applies cleanly against PostgreSQL 16
- [X] T010 Create seed script in src/lib/db/seed.ts — seed initial system roles and permissions per `data-model.md` `Role.name`, `Role.display_name`, `Role.is_system`, `Permission.code`, `Permission.module`, `RolePermission` assignments; roles: superadmin, director, admin_institucional, personal_administrativo, docente, tutor, padre, estudiante
- [X] T011 [P] Implement Prisma singleton client in src/lib/db/client.ts per plan.md project structure
- [X] T012 [P] Implement password hashing utilities (Argon2id) in src/lib/security/hash.ts — `hashPassword()`, `verifyPassword()` per research.md ADR-004
- [X] T013 [P] Implement token utilities in src/lib/security/token.ts — `generateToken()`, `hashToken()` (SHA-256), `encryptTokenPayload()`/`decryptTokenPayload()` (AES-256-GCM with `EMAIL_TOKEN_KEY`) per research.md email retry section
- [X] T014 [P] Implement constant-time comparison in src/lib/security/constant-time.ts — `constantTimeEqual()` for INIT_SECRET validation and token comparison per contracts/auth.md
- [X] T015 [P] Implement error types and handling strategy in src/lib/errors/ — structured `{ success: boolean, data?, error? }` responses per contracts/api-overview.md Conventions; domain error codes per contracts
- [X] T016 [P] Implement EmailAdapter interface and ResendAdapter in src/lib/email/adapter.ts — `sendEmail()` with `Idempotency-Key` header support per `data-model.md` `EmailDelivery.idempotency_key`; adapter pattern per research.md ADR-005; the idempotency key is passed by the caller (not generated inside the adapter)
- [X] T017 Implement audit.log service in src/modules/audit/services/audit-log.ts — per contracts/audit.md: accepts `{ userId?, operation, entityType, entityId?, beforeValue?, afterValue?, reason?, ipAddress?, tx? }`; uses `tx` (PrismaTransactionClient) when provided for atomic audit within business transaction; sanitizes `beforeValue`/`afterValue` excluding secrets per `data-model.md` AuditLog sanitization policy; constraints per `data-model.md` `AuditLog.operation`, `AuditLog.entity_type`
- [X] T018 Implement session verification middleware in src/middleware.ts — verify `Session.token_hash` via cookie, check `Session.expires_at` and `Session.last_active_at` for inactivity expiration, update `Session.last_active_at` on activity; per `data-model.md` `Session.token_hash`, `Session.ip_address` (VARCHAR 45 NULLABLE), `Session.expires_at`, `Session.last_active_at`; cookie: HttpOnly, Secure, SameSite=Lax (explicit per research.md)
- [X] T019 Implement basic canPerform in src/modules/authorization/services/can-perform.ts — initial version: checks user has active role (UserRole where `revoked_at` IS NULL) with matching permission for the requested action; returns `{ allowed: boolean, grantingRole?: string, reason?: string }`; profile status gate deferred to US-4 (T069); per contracts/users.md canPerform
- [X] T020 Implement protectedAction wrapper in src/lib/actions/protected.ts — per contracts/api-overview.md: `protectedAction(action, permission, context?)` → 1) getSession (T018), 2) Zod.parse, 3) canPerform (T019), 4) invoke module service, 5) return typed result; depends on T017, T018, T019
- [X] T021 [P] Install and configure shadcn/ui component library in src/components/ui/ per plan.md Primary Dependencies
- [X] T022 Create base layout: root layout in src/app/layout.tsx, authenticated dashboard layout with sidebar and header in src/components/layout/ and src/app/(dashboard)/layout.tsx, landing redirect in src/app/page.tsx per plan.md Project Structure
- [X] T023 [P] Setup test database environment in tests/helpers/ — test DB configuration (separate `DATABASE_URL_TEST`), Prisma migration runner for tests, seed helpers, cleanup hooks (transaction rollback or truncation between tests); per Constitution Principle VIII
- [X] T024 Integration tests for DB constraints in tests/integration/db-constraints.test.ts — verify: (a) all partial unique indexes reject duplicates correctly, (b) CHECK constraints reject invalid data (e.g., `end_date` <= `start_date` for AcademicPeriod), (c) AuditLog immutability trigger blocks UPDATE/DELETE, (d) referential integrity (cascade/restrict behavior per data-model.md); per T009 custom SQL migration

**Checkpoint**: Foundation ready — protectedAction, session middleware, basic canPerform, audit service, email adapter, and test infrastructure operational. User story implementation can now begin.

---

## Phase 3: User Story 1 — Registro y configuración de la institución educativa (Priority: P1) 🎯 MVP

**Goal**: Superadmin initialization + institution registration with education levels, grades, and sections

**Independent Test**: Create superadmin, register institution, configure levels/grades/sections, verify hierarchical structure is consistent and queryable

**Verifiable Checkpoint Criteria**:
- initializeSuperAdmin creates exactly one superadmin (concurrent attempts rejected via advisory lock)
- Institution v1 rejects second institution (serializable transaction)
- Education levels → grades → sections hierarchy queryable and consistent
- All mutations audited with transactional integrity (audit.log(tx))
- Acceptance scenarios from spec.md US-1 passing

### Implementation for User Story 1

- [X] T025 [US1] Create Zod validators for institution module in src/modules/institution/validators/ and types in src/modules/institution/types.ts; also create initializeSuperAdmin input schema in src/modules/auth/validators/initialize.ts (email, password policy, document, initSecret)
- [X] T026 [US1] Implement initializeSuperAdmin service in src/modules/auth/services/initialize.ts — per contracts/auth.md: `INIT_SECRET` validation (constant-time), `pg_advisory_xact_lock` for concurrency, serializable transaction; creates Person + UserAccount + superadmin Role; constraints per `data-model.md` `Person.institution_id` (NULL for superadmin), `UserAccount.password_hash` (set immediately, not NULL), `UserAccount.status` ('active'); errors: `SYSTEM_ALREADY_INITIALIZED`, `INVALID_INIT_SECRET`
- [X] T027 [US1] Implement createInstitution and updateInstitution services in src/modules/institution/services/institution.ts — per contracts/institution.md: v1 rejects if institution exists (serializable transaction); updateInstitution uses optimistic locking; constraints per `data-model.md` `Institution.name`, `Institution.modular_code`, `Institution.address` (TEXT NOT NULL), `Institution.email`, `Institution.phones`, `Institution.logo_url` (VARCHAR 500 NULLABLE), `Institution.version`; audit.log(tx) for identity changes
- [X] T028 [P] [US1] Implement setEducationLevels service in src/modules/institution/services/education-levels.ts — per contracts/institution.md; constraints per `data-model.md` `EducationLevel.name`, unique(`institution_id`, `name`), `EducationLevel.is_enabled`, `EducationLevel.display_order` (INT NOT NULL)
- [X] T029 [P] [US1] Implement createGrade and deactivateGrade services in src/modules/institution/services/grades.ts — per contracts/institution.md; constraints per `data-model.md` `Grade.name`, unique(`education_level_id`, `name`), `Grade.is_active`, `Grade.display_order` (INT NOT NULL); deactivateGrade allows physical delete only if no history
- [X] T030 [P] [US1] Implement createSection and deactivateSection services in src/modules/institution/services/sections.ts — per contracts/institution.md; constraints per `data-model.md` `Section.name`, unique(`grade_id`, `name`), `Section.is_active` (BOOLEAN NOT NULL DEFAULT TRUE — FR-INS-005: deactivation required for sections with historical records; physical delete only if no history); validates grade belongs to enabled level
- [X] T031 [US1] Create Server Actions and initialization page (superadmin setup form with INIT_SECRET field) in src/app/(auth)/inicializar/page.tsx; institution CRUD actions in src/app/(dashboard)/institucion/
- [X] T032 [US1] Create institution management pages (institution overview/edit, education levels toggle, grades list/create, sections list/create) in src/app/(dashboard)/institucion/
- [X] T033 [P] [US1] Unit tests in tests/unit/institution/ — initializeSuperAdmin concurrency (advisory lock prevents double creation), institution v1 restriction (serializable rejects second institution), hierarchy validation (section requires enabled level, grade uniqueness within level), deactivation rules (deactivateGrade/deactivateSection: physical delete only if no history, otherwise set `is_active` = false per FR-INS-005), audit.log(tx) called within transaction
- [X] T034 [P] [US1] Integration test in tests/integration/institution-setup.test.ts — full institution setup flow: init superadmin → create institution → set education levels → create grades → create sections → verify hierarchical queries; verify AuditLog entries present for each mutation

**Checkpoint**: User Story 1 fully functional — institution with hierarchical structure created and manageable; superadmin initialized with concurrent-safe flow. **Note**: Core logic verified by integration tests (T033–T034) via direct service calls. Full UI acceptance (authenticated institution management) requires US-2 login capability — UI-based acceptance scenarios validated after US-2 completion

---

## Phase 4: User Story 2 — Inicio de sesión y gestión de acceso (Priority: P1)

**Goal**: Login, logout, session management, password recovery with rate limiting

**Independent Test**: Login with valid/invalid credentials, verify rate limiting, test logout, execute full password recovery flow

**Verifiable Checkpoint Criteria**:
- Login with invalid credentials returns generic error (no email enumeration)
- Rate limiting locks account after N failed attempts
- Session token generated per login (session fixation mitigation)
- Password reset uses atomic token consumption (`UPDATE ... WHERE ... RETURNING *`)
- All sessions invalidated on password reset
- SameSite=Lax cookie set explicitly

### Implementation for User Story 2

- [X] T035 [US2] Create Zod validators for auth module in src/modules/auth/validators/ and types in src/modules/auth/types.ts — password policy validation per FR-AUT-006; login, resetPassword, requestPasswordReset input schemas
- [X] T036 [US2] Implement login service with rate limiting in src/modules/auth/services/login.ts — per contracts/auth.md: generic error message for all failures; progressive lockout after N attempts; records LoginAttempt; generates new session token per login (session fixation mitigation per research.md); constraints per `data-model.md` `UserAccount.failed_login_attempts`, `UserAccount.locked_until`, `LoginAttempt.email`, `LoginAttempt.ip_address` (VARCHAR 45 NULLABLE), `LoginAttempt.success` (BOOLEAN NOT NULL), `LoginAttempt.failure_reason`, `LoginAttempt.attempted_at` (TIMESTAMPTZ NOT NULL)
- [X] T037 [P] [US2] Implement logout service in src/modules/auth/services/logout.ts — per contracts/auth.md: invalidate session in DB, delete cookie
- [X] T038 [US2] Implement requestPasswordReset service in src/modules/auth/services/password-reset.ts — per contracts/auth.md: always returns success (no email enumeration); generates token + creates EmailDelivery record with `token_payload_encrypted` and stable `idempotency_key` (generated once per EmailDelivery record); constraints per `data-model.md` `PasswordResetToken.token_hash`, `PasswordResetToken.expires_at`, `EmailDelivery.token_payload_encrypted`, `EmailDelivery.idempotency_key`
- [X] T039 [US2] Implement resetPassword service with atomic token consumption in src/modules/auth/services/reset-password.ts — per contracts/auth.md: `UPDATE PasswordResetToken SET used_at = NOW() WHERE token_hash = SHA256(token) AND used_at IS NULL AND expires_at > NOW() RETURNING *`; invalidates all sessions; audit.log(tx); constraints per `data-model.md` `PasswordResetToken.used_at`
- [X] T040 [US2] Create Server Actions for auth (login, logout, requestPasswordReset, resetPassword) in src/app/(auth)/
- [X] T041 [US2] Create login page in src/app/(auth)/login/page.tsx — email + password form, generic error messages, redirect to dashboard on success
- [X] T042 [US2] Create password recovery pages (request form at src/app/(auth)/recuperar-acceso/page.tsx, reset form at src/app/(auth)/recuperar-acceso/restablecer/page.tsx)
- [X] T043 [P] [US2] Unit tests in tests/unit/auth/ — rate limiting (progressive lockout timing), session fixation mitigation (new token per login, existing sessions NOT invalidated), generic error messages (same response for all failure types), atomic token consumption (concurrent resetPassword calls — only first succeeds)
- [X] T044 [P] [US2] Integration test in tests/integration/auth-flow.test.ts — login flow (valid credentials → session created, invalid → LoginAttempt recorded, locked → reject), password recovery (request → token created → reset → sessions invalidated → verify new password works)
- [X] T045 [US2] E2E test in tests/e2e/auth.spec.ts — full browser flow: login → verify dashboard access → logout → verify redirect → request password recovery → reset password → login with new password

**Checkpoint**: User Stories 1 AND 2 functional — superadmin can initialize, create institution, login, logout, and recover password. **Note**: Email delivery for password recovery creates EmailDelivery records; automatic retry on initial send failure relies on the email retry job (T052, US-3). US-2 validates successful initial email send; full retry capability verified at US-3 checkpoint

---

## Phase 5: User Story 3 — Creación y administración de cuentas de usuario (Priority: P1)

**Goal**: Person management, user account creation with activation flow, account lifecycle (activate, deactivate, reactivate), email retry mechanism

**Independent Test**: Create person + account, verify activation email sent, complete activation, test deactivation/reactivation, verify email retry with stable idempotency key

**Verifiable Checkpoint Criteria**:
- Account created in `pending_activation` with `password_hash` NULL
- Activation email sent with encrypted token payload for retry reconstruction
- activateAccount uses atomic token consumption (`UPDATE ... WHERE ... RETURNING *`)
- Email retry job reuses existing `EmailDelivery.idempotency_key` (stable across retries of the same delivery)
- resendActivationEmail creates NEW EmailDelivery record with new idempotency_key; handles expired tokens by regenerating
- Deactivation is always explicit admin operation (FR-DOC-007); invalidates all sessions
- Last superadmin cannot be deactivated (FR-AUT-014)

### Implementation for User Story 3

- [X] T046 [US3] Create Zod validators for identity module in src/modules/identity/validators/ and types in src/modules/identity/types.ts — person document validation, account creation input schemas
- [X] T047 [US3] Implement createPerson and updatePersonDocument services in src/modules/identity/services/person.ts — per contracts/users.md: returns existing person if document match (FR-AUT-017); updatePersonDocument with optimistic lock and full audit (before + after + reason); constraints per `data-model.md` `Person.first_names` (VARCHAR 150 NOT NULL), `Person.last_names` (VARCHAR 150 NOT NULL), `Person.document_type`, `Person.document_number`, `Person.birth_date` (DATE NOT NULL), partial unique(`institution_id`, `document_type`, `document_number`) WHERE `institution_id` IS NOT NULL, `Person.version`; service validates `Person.institution_id` NOT NULL for non-superadmin
- [X] T048 [US3] Implement createUserAccount service with email delivery in src/modules/auth/services/user-account.ts — per contracts/users.md: creates account in `pending_activation`, generates activation token, encrypts token for retry, creates EmailDelivery record with stable `idempotency_key` (generated once per record, NOT regenerated per retry), sends email via adapter; constraints per `data-model.md` `UserAccount.email` (UNIQUE), `UserAccount.password_hash` (NULL for `pending_activation`), `UserAccount.activation_token_hash`, `UserAccount.status`, `EmailDelivery.token_payload_encrypted`, `EmailDelivery.idempotency_key`, `EmailDelivery.email_type`, `EmailDelivery.recipient_email`
- [X] T049 [US3] Implement activateAccount service with atomic token consumption in src/modules/auth/services/activate.ts — per contracts/auth.md: `UPDATE UserAccount SET activation_token_hash = NULL, password_hash = newHash, status = 'active' WHERE activation_token_hash = SHA256(token) AND activation_expires_at > NOW() AND status = 'pending_activation' RETURNING *`; clears `EmailDelivery.token_payload_encrypted`; audit.log(tx); constraints per `data-model.md` `UserAccount.activation_token_hash`, `UserAccount.activation_expires_at`, `UserAccount.status`
- [X] T050 [US3] Implement deactivateUserAccount and reactivateUserAccount services in src/modules/auth/services/account-status.ts — per contracts/users.md: deactivate invalidates all sessions, checks not last superadmin (FR-AUT-014); deactivation is always explicit admin operation (FR-DOC-007); constraints per `data-model.md` `UserAccount.deactivation_reason` ('admin'|'security'), `UserAccount.status`, `UserAccount.version`
- [X] T051 [US3] Implement resendActivationEmail service in src/modules/auth/services/resend-activation.ts — per contracts/auth.md: validates account in `pending_activation`; token lifecycle coherence: if existing activation token has NOT expired → reconstruct URL from `EmailDelivery.token_payload_encrypted` via decryption; if token HAS expired → regenerate activation token (update `UserAccount.activation_token_hash`, `activation_expires_at`), encrypt new payload; in both cases create NEW EmailDelivery record with NEW `idempotency_key` (this is a new logical delivery, not a retry); audit.log(tx)
- [X] T052 [US3] Implement email retry job in src/lib/email/retry-job.ts — queries EmailDelivery records with `status` = 'pending' or 'failed' (transient) and `retry_count` < `max_retries`; decrypts `token_payload_encrypted` for URL reconstruction; REUSES the existing `EmailDelivery.idempotency_key` for each retry attempt (stable key protects against duplicate sends if the previous attempt was accepted but response was lost); increments `retry_count`; updates `status` based on result; designed for external cron invocation per plan.md; differentiates retry (same key, same record) from new send (new record via T051 resendActivationEmail); constraints per `data-model.md` `EmailDelivery.status` ENUM ('pending','sent','delivered','failed'), `EmailDelivery.retry_count` (INT NOT NULL), `EmailDelivery.max_retries` (INT NOT NULL), `EmailDelivery.external_id` (VARCHAR 255 NULLABLE — provider ID for idempotency verification), `EmailDelivery.last_error` (TEXT NULLABLE)
- [X] T053 [US3] Create Server Actions for user management (createPerson, createUserAccount, deactivateUserAccount, reactivateUserAccount, resendActivation) in src/app/(dashboard)/usuarios/
- [X] T054 [US3] Create user management pages (user list with status filters, create person + account form, user detail view with account status and profile links) in src/app/(dashboard)/usuarios/
- [X] T055 [US3] Create account activation page in src/app/(auth)/activar-cuenta/page.tsx — token from URL, password creation form, calls activateAccount
- [X] T056 [P] [US3] Unit tests in tests/unit/identity/ — token atomicity for activateAccount (concurrent calls — only first succeeds), deactivation rules (last superadmin rejected, FR-AUT-014), email idempotency (stable `idempotency_key` reused across retries of same EmailDelivery; new key for new delivery via resendActivation), person document uniqueness (partial unique index behavior)
- [X] T057 [P] [US3] Integration test in tests/integration/account-lifecycle.test.ts — full account lifecycle: createPerson → createUserAccount → verify EmailDelivery created with idempotency_key → trigger retry job → verify same idempotency_key reused → activateAccount → login → deactivateUserAccount → verify sessions invalidated → reactivateUserAccount; verify AuditLog entries for each mutation
- [X] T058 [US3] E2E test in tests/e2e/account-activation.spec.ts — browser flow: admin creates person + account → verify activation page renders → set password → activate → login with new account

**Checkpoint**: All P1 stories functional — institution created, users managed, authentication working end-to-end, email retry mechanism operational with correct idempotency strategy

---

## Phase 6: User Story 8 — Configuración de periodo académico (Priority: P3, technical enabler — moved up)

**Goal**: Academic period creation, activation (one active at a time), sub-period management, period close with auto-finalization

**Independent Test**: Create period, add sub-periods (verify no overlap), activate period, close period (verify all associations/assignments auto-finalized)

**⚠️ Execution Order Note**: Although P3 by business priority, US-8 is repositioned here because US-5 (T081) and US-6 (T090) section association/assignment tasks require an active academic period. This distinguishes business priority (P3) from technical execution order.

**Verifiable Checkpoint Criteria**:
- Only one period can be active at a time (partial unique index enforced)
- Sub-periods cannot overlap and must fall within parent period dates
- closeAcademicPeriod auto-finalizes all StudentSectionAssociation, TeacherSectionAssignment, TutoringAssignment for the period
- All period mutations audited with transactional integrity

### Implementation for User Story 8

- [X] T059 [US8] Create Zod validators for academic period module in src/modules/academic-periods/validators/ and types in src/modules/academic-periods/types.ts
- [X] T060 [US8] Implement createAcademicPeriod and activateAcademicPeriod services in src/modules/academic-periods/services/period.ts — per contracts/institution.md; activation rejects if another period active; constraints per `data-model.md` `AcademicPeriod.name`, `AcademicPeriod.status` ENUM, `AcademicPeriod.start_date`/`end_date` CHECK, `AcademicPeriod.version`, partial unique(`institution_id`) WHERE `status` = 'active'; audit.log(tx)
- [X] T061 [US8] Implement closeAcademicPeriod with auto-finalization in src/modules/academic-periods/services/period.ts — per contracts/institution.md: transactional; auto-finalizes all `StudentSectionAssociation`, `TeacherSectionAssignment`, `TutoringAssignment` for the period; records `AcademicPeriod.closed_at`; audit.log(tx)
- [X] T062 [P] [US8] Implement createSubPeriod service in src/modules/academic-periods/services/sub-period.ts — per contracts/institution.md; validates no overlap and dates within parent period; constraints per `data-model.md` `SubPeriod.name`, `SubPeriod.start_date`/`end_date` (within parent period), `SubPeriod.display_order` (INT NOT NULL)
- [X] T063 [US8] Create Server Actions for period management (create, activate, close, create sub-period) in src/app/(dashboard)/periodos/
- [X] T064 [US8] Create period management pages (period list with status badges, create form, period detail with sub-period management, activate/close actions) in src/app/(dashboard)/periodos/
- [X] T065 [P] [US8] Unit tests in tests/unit/academic-periods/ — period activation exclusivity (partial unique index prevents two active periods), sub-period overlap prevention (reject overlapping dates), sub-period date range validation (must be within parent), closeAcademicPeriod auto-finalization logic
- [X] T066 [P] [US8] Integration test in tests/integration/period-lifecycle.test.ts — full period lifecycle: create period → add sub-periods → activate → create associations/assignments (via direct DB setup) → close → verify all associations/assignments auto-finalized with correct end reasons

**Checkpoint**: Academic periods functional — full lifecycle including auto-finalization; US-5/US-6 section association/assignment tasks now have their prerequisite satisfied

---

## Phase 7: User Story 4 — Asignación de roles y autorización contextual (Priority: P2)

**Goal**: Role assignment/revocation, enhanced canPerform with profile status gate and grantingRole, tutoring assignment

**Independent Test**: Assign multiple roles to user, verify contextual access restrictions (docente only sees assigned sections, tutor only sees assigned group), verify role revocation respects FR-ROL-006, verify profile status gate per FR-DOC-007

**Verifiable Checkpoint Criteria**:
- canPerform evaluates profile status as gate condition (inactive profiles don't grant permissions)
- canPerform returns `grantingRole` identifying which role authorized the action
- Last role cannot be revoked from active account (FR-ROL-006)
- Tutoring assignment requires active period and Tutor role
- One active tutor per section per period (PEN-004 default)

### Implementation for User Story 4

- [X] T067 [US4] Create Zod validators for authorization module in src/modules/authorization/validators/ and types in src/modules/authorization/types.ts
- [X] T068 [P] [US4] Create Zod validators and types for tutoring module in src/modules/tutoring/validators/ and src/modules/tutoring/types.ts
- [X] T069 [US4] Enhance canPerform with profile status gate in src/modules/authorization/services/can-perform.ts — per contracts/users.md: adds profile status evaluation (inactive `TeacherProfile`/`StaffProfile` don't grant permissions per FR-DOC-007); selects highest-detail `grantingRole` when multiple roles match; extends basic implementation from T019; constraints per `data-model.md` `TeacherProfile.status`, `StaffProfile.status`
- [X] T070 [P] [US4] Implement getUserEffectivePermissions in src/modules/authorization/services/permissions.ts — per contracts/users.md: evaluates active roles and contextual restrictions; returns `{ permissions, contextualAccess: { sections, students } }`
- [X] T071 [US4] Implement assignRole and revokeRole services in src/modules/authorization/services/roles.ts — per contracts/users.md; revokeRole validates FR-ROL-006 (last role cannot be revoked from active account); marks with `revoked_at`/`revoked_by`; audit.log(tx); constraints per `data-model.md` `UserRole` partial unique(`user_id`, `role_id`) WHERE `revoked_at` IS NULL, `UserRole.revoked_at`, `UserRole.revoked_by`
- [X] T072 [US4] Implement assignTutor, reassignTutor, removeTutor services in src/modules/tutoring/services/tutoring.ts — per contracts/teachers.md; reassignTutor is transactional (close + create); constraints per `data-model.md` `TutoringAssignment` partial unique(`section_id`, `academic_period_id`) WHERE `status` = 'active', `TutoringAssignment.status`, `TutoringAssignment.end_reason`; requires active period (satisfied by US-8 Phase 6)
- [X] T073 [US4] Create Server Actions for role assignment, role revocation, and tutoring management in src/app/(dashboard)/roles/
- [X] T074 [US4] Create role management pages (user role list, assign/revoke role form, tutoring assignment view) in src/app/(dashboard)/roles/
- [X] T075 [P] [US4] Unit tests in tests/unit/authorization/ — canPerform profile status gate (inactive teacher profile → permissions denied even with active role), canPerform grantingRole selection (multiple roles → highest-detail returned), last-role revocation rejected (FR-ROL-006), tutoring assignment requires active period and Tutor role
- [X] T076 [P] [US4] Integration test in tests/integration/authorization.test.ts — multi-role user authorization: user with docente + padre roles → canPerform returns different grantingRole per context; tutoring assignment lifecycle (assign → reassign → remove) with active period dependency

**Checkpoint**: Authorization system functional — contextual access verified per role, profile status gates enforced per FR-DOC-007, tutoring assignments operational

---

## Phase 8: User Story 5 — Registro del expediente del estudiante (Priority: P2)

**Goal**: Student profile CRUD, status transitions, section association/reassignment, contextual student queries

**Independent Test**: Register student, associate to section, change status (verify auto-close), reassign section (verify history), query students with different roles (verify access restrictions)

**Verifiable Checkpoint Criteria**:
- Student code auto-generated and unique
- changeStudentStatus auto-closes active section association when transitioning to withdrawn/transferred/graduated
- Section association requires active academic period (provided by US-8)
- Student queries respect contextual access (docente → assigned sections only, padre → access denied for list, admin → full)
- All status transitions recorded in StudentStateTransition

### Implementation for User Story 5

- [x] T077 [US5] Create Zod validators for students module in src/modules/students/validators/ and types in src/modules/students/types.ts
- [x] T078 [US5] Implement createStudentProfile service in src/modules/students/services/student.ts — per contracts/students.md: auto-generates student code; constraints per `data-model.md` `StudentProfile.student_code` (UNIQUE, auto-generated), `StudentProfile.gender` (VARCHAR 20 NULLABLE — PEN-001 pending), `StudentProfile.address` (TEXT NULLABLE), `StudentProfile.status`, `StudentProfile.emergency_contact_name`, `StudentProfile.emergency_contact_relation`, `StudentProfile.emergency_contact_phone`, unique(`person_id`, `institution_id`)
- [x] T079 [US5] Implement updateStudentProfile service in src/modules/students/services/student.ts — per contracts/students.md; constraints per `data-model.md` `StudentProfile.version` (optimistic lock); same file as T078 — must be sequential
- [x] T080 [US5] Implement changeStudentStatus with auto-close association in src/modules/students/services/student-status.ts — per contracts/students.md: transactional; constraints per `data-model.md` `StudentProfile.status` ENUM transitions (active → withdrawn/transferred/graduated); auto-closes `StudentSectionAssociation.end_date`/`end_reason`; records `StudentStateTransition` with constraints per `data-model.md` `StudentStateTransition.from_status` (VARCHAR 20 NOT NULL), `StudentStateTransition.to_status` (VARCHAR 20 NOT NULL), `StudentStateTransition.reason` (TEXT NOT NULL); audit.log(tx)
- [x] T081 [US5] Implement associateStudentToSection and reassignStudentSection in src/modules/students/services/association.ts — per contracts/students.md: reassign is transactional (close + create with history); constraints per `data-model.md` `StudentSectionAssociation` partial unique(`student_id`, `academic_period_id`) WHERE `end_date` IS NULL; requires active period (satisfied by US-8 Phase 6)
- [x] T082 [US5] Implement student query services (listStudentsBySection, getStudentProfile, searchStudents) with contextual access in src/modules/students/services/query.ts — per contracts/students.md: uses canPerform for role-based filtering (docente → assigned sections only, padre → access denied for list, admin → full access); data minimization per role
- [x] T083 [US5] Create Server Actions for student management (create, update, changeStatus, associate, reassign, list, get, search) in src/app/(dashboard)/estudiantes/
- [x] T084 [US5] Create student management pages (student list with filters, create form, detail view with section history, section assignment panel) in src/app/(dashboard)/estudiantes/
- [x] T085 [P] [US5] Unit tests in tests/unit/students/ — student status transitions (auto-close association on withdrawal/transfer/graduation), student code generation (uniqueness), contextual query restrictions (docente sees only assigned sections per canPerform.grantingRole)
- [x] T086 [P] [US5] Integration test in tests/integration/student-lifecycle.test.ts — student lifecycle: createStudentProfile → associateStudentToSection (with active period) → reassignStudentSection (verify history preserved) → changeStudentStatus (verify auto-close); data isolation: docente queries only return students in assigned sections

**Checkpoint**: Student records functional — profiles, status lifecycle, section associations, and contextual queries working

---

## Phase 9: User Story 6 — Registro de docentes y personal, asignación institucional (Priority: P2)

**Goal**: Teacher and staff profile CRUD, status changes (FR-DOC-007 profile independence), section assignment/reassignment

**Independent Test**: Register teacher/staff, change status (verify account NOT deactivated per FR-DOC-007, verify multi-profile scenario), assign to section, reassign (verify history)

**Verifiable Checkpoint Criteria**:
- Teacher profile deactivation does NOT deactivate account nor invalidate sessions (FR-DOC-007)
- canPerform denies permissions for inactive teacher profile while preserving other profiles' access
- Returns `noActiveProfiles: true` as recommendation when last active profile deactivated
- Section assignment requires active period + institution match + active teacher
- All status transitions audited

### Implementation for User Story 6

- [X] T087 [US6] Create Zod validators for teachers module in src/modules/teachers/validators/ and types in src/modules/teachers/types.ts
- [X] T088 [P] [US6] Implement createTeacherProfile service in src/modules/teachers/services/teacher.ts — per contracts/teachers.md; constraints per `data-model.md` `TeacherProfile.email` (VARCHAR 254 NULLABLE), `TeacherProfile.phone` (VARCHAR 20 NULLABLE), `TeacherProfile.specialty`, `TeacherProfile.status`, `TeacherProfile.version`, unique(`person_id`, `institution_id`)
- [X] T089 [P] [US6] Implement createStaffProfile service in src/modules/teachers/services/staff.ts — per contracts/teachers.md; constraints per `data-model.md` `StaffProfile.email` (VARCHAR 254 NULLABLE), `StaffProfile.phone` (VARCHAR 20 NULLABLE), `StaffProfile.position` (NOT NULL), `StaffProfile.status`, `StaffProfile.version`, unique(`person_id`, `institution_id`)
- [X] T090 [US6] Implement changeTeacherStatus and changeStaffStatus services (FR-DOC-007) in src/modules/teachers/services/status.ts — per contracts/teachers.md: transactional; profile deactivation does NOT deactivate account nor invalidate sessions; `canPerform` evaluates profile status as gate condition; returns `{ success, noActiveProfiles? }` as recommendation; constraints per `data-model.md` `TeacherProfile.status` ENUM, `StaffProfile.status` ENUM; audit.log(tx)
- [X] T091 [US6] Implement assignTeacherToSection, reassignTeacherSection, removeTeacherFromSection in src/modules/teachers/services/assignment.ts — per contracts/teachers.md: reassign is transactional (close + create with history); validates `INSTITUTION_MISMATCH` (teacher and section same institution); constraints per `data-model.md` `TeacherSectionAssignment` partial unique(`teacher_id`, `section_id`, `academic_period_id`) WHERE `status` = 'active', `TeacherSectionAssignment.status`, `TeacherSectionAssignment.end_reason`; requires active period (satisfied by US-8 Phase 6)
- [X] T092 [US6] Create Server Actions for teacher and staff management in src/app/(dashboard)/docentes/ and src/app/(dashboard)/personal/
- [X] T093 [US6] Create teacher management pages (teacher list, create form, detail view with assignment history, section assignment panel) in src/app/(dashboard)/docentes/
- [X] T094 [US6] Create staff management pages (staff list, create form, detail view) in src/app/(dashboard)/personal/
- [X] T095 [P] [US6] Unit tests in tests/unit/teachers/ — FR-DOC-007 (profile deactivation does NOT deactivate account: verify sessions remain valid, canPerform denies teacher permissions but preserves padre permissions for same person), noActiveProfiles recommendation returned when applicable, institution mismatch validation for section assignment
- [X] T096 [P] [US6] Integration test in tests/integration/teacher-lifecycle.test.ts — teacher profile + status change: multi-profile scenario (person with docente + padre profiles → deactivate teacher → padre access preserved, teacher access denied → reactivate teacher → both restored); section assignment lifecycle (assign → reassign with history → remove)

**Checkpoint**: Teacher/staff management functional — profiles, FR-DOC-007 status independence, section assignments working

---

## Phase 10: User Story 7 — Registro de padres y vinculación con estudiantes (Priority: P2)

**Goal**: Parent profile CRUD, parent-student link lifecycle (request → review → approve/reject, revoke)

**Independent Test**: Register parent, create link request, verify/approve link, test parent sees only authorized students, revoke link (verify immediate access restriction), test rejected link allows new request

**Verifiable Checkpoint Criteria**:
- Link lifecycle follows state machine: requested → under_review → authorized | rejected
- authorized → revoked is a valid transition; rejected/revoked are terminal states
- Parent and student must belong to same institution
- rejection_reason required when rejected; revocation_reason required when revoked
- After revocation, parent immediately loses access to that student's information
- Each transition audited

### Implementation for User Story 7

- [X] T097 [US7] Create Zod validators for parents module in src/modules/parents/validators/ and types in src/modules/parents/types.ts
- [X] T098 [US7] Implement createParentProfile service in src/modules/parents/services/parent.ts — per contracts/parents.md; constraints per `data-model.md` `ParentProfile.email` (VARCHAR 254 NULLABLE), `ParentProfile.phone` (VARCHAR 20 NULLABLE), `ParentProfile` unique(`person_id`, `institution_id`), `ParentProfile.version`
- [X] T099 [US7] Implement parent-student link lifecycle (requestLink, reviewLink, approveLink, rejectLink, revokeLink) in src/modules/parents/services/link.ts — per contracts/parents.md: validates institution match (`ParentProfile.institution_id` = `StudentProfile.institution_id`); each transition audited; constraints per `data-model.md` `ParentStudentLink.status` ENUM, `ParentStudentLink.relationship_type` ENUM, `ParentStudentLink.reviewed_at`/`.reviewed_by`, `ParentStudentLink.resolved_at`/`.resolved_by`, `ParentStudentLink.revoked_at`/`.revoked_by`, partial unique(`parent_id`, `student_id`) WHERE `status` NOT IN ('rejected','revoked'), `ParentStudentLink.rejection_reason` (required when rejected), `ParentStudentLink.revocation_reason` (required when revoked); `rejected`/`revoked` are terminal states
- [X] T100 [US7] Create Server Actions for parent profile and link operations in src/app/(dashboard)/padres/
- [X] T101 [US7] Create parent management pages (parent list, create form, parent detail) in src/app/(dashboard)/padres/
- [X] T102 [US7] Create link management pages (pending links queue, review/approve/reject flow, authorized links list, revoke action) in src/app/(dashboard)/padres/
- [X] T103 [P] [US7] Unit tests in tests/unit/parents/ — link state machine (terminal states: rejected/revoked cannot transition further; re-request after rejection creates new link), institution match validation (parent and student different institution → reject), rejection/revocation reason required (empty reason → validation error)
- [X] T104 [P] [US7] Integration test in tests/integration/parent-link-lifecycle.test.ts — full link lifecycle: requestLink → reviewLink → approveLink → verify parent can access student info → revokeLink → verify parent access denied immediately; also: requestLink → reviewLink → rejectLink → verify new requestLink allowed

**Checkpoint**: Parent-student linking functional — full link lifecycle working with access restrictions

---

## Phase 11: User Story 9 — Consulta del expediente del estudiante por padre autorizado (Priority: P3)

**Goal**: Parent portal with read-only access to linked students' basic information, data minimization

**Independent Test**: Authenticate as parent, verify linked students list, verify detail view shows only basic info, verify no access to unlinked students, verify no student search capability

**Verifiable Checkpoint Criteria**:
- Parent sees only students with authorized link
- Student detail shows only basic info (name, grade, section, status, education level) — no emergency contacts, no full profile
- No student search capability for parents (FR-APO-007)
- Access to unlinked student returns ACCESS_DENIED

### Implementation for User Story 9

- [X] T105 [US9] Implement getLinkedStudents and getStudentInfoForParent services in src/modules/parents/services/portal.ts — per contracts/parents.md: validates authorized link; getLinkedStudents returns only students with `ParentStudentLink.status` = 'authorized'; getStudentInfoForParent applies data minimization (basic info, section, education level only); no search capability (FR-APO-007)
- [X] T106 [US9] Create Server Actions for parent portal in src/app/(dashboard)/padres/portal/
- [X] T107 [US9] Create parent portal pages (linked students list with name/grade/section/status, student detail view with minimized information) in src/app/(dashboard)/padres/portal/
- [X] T108 [P] [US9] Unit tests in tests/unit/parents/portal/ — data minimization (parent view excludes emergency contact, full address, internal notes), no search capability (FR-APO-007 — searchStudents denies access to parent role), access denied for unlinked student
- [X] T109 [US9] E2E test in tests/e2e/parent-portal.spec.ts — full parent portal flow: authenticate as parent → view linked students list → open student detail → verify minimized data displayed → attempt to access unlinked student → verify access denied → verify no search UI available

**Checkpoint**: All user stories functional — parent portal validates end-to-end flow from linking through authorized access with data minimization

---

## Phase 12: Polish & Cross-Cutting Concerns

**Purpose**: Cross-cutting verification, pending decisions, performance validation, audit integrity, and quickstart scenarios

### Audit & Verification

- [X] T110 [P] Implement queryAuditLog service for admin view in src/modules/audit/services/query.ts — per contracts/audit.md: paginated, filtered by entityType/entityId/userId/dateRange/operation; sanitized output; `pageSize` max 200; auth: superadmin, director, admin with explicit permission
- [X] T111 Create audit log viewer pages (filterable log list with pagination) in src/app/(dashboard)/auditoria/
- [X] T112 Audit transactional integrity verification — review all auditable operations from contracts/audit.md registry (25+ operations) and verify each mutation service calls `audit.log({ ..., tx })` WITHIN the `prisma.$transaction`; verify no mutation bypasses audit; checklist: system.initialize, account.create, account.activate, account.deactivate, account.reactivate, account.password_reset, person.document_update, role.assign, role.revoke, teacher.section_assign, teacher.section_reassign, teacher.section_remove, teacher.status_change, staff.status_change, tutoring.assign, tutoring.reassign, tutoring.remove, parent_link.request, parent_link.review, parent_link.approve, parent_link.reject, parent_link.revoke, student.associate_section, student.reassign_section, student.status_change, institution.update_identity, period.activate, period.close

### Quality & Security

- [X] T113 [P] Responsive design pass (360px+ per plan.md) and accessibility review (WCAG 2.1 AA reference per Constitution VII) across all pages
- [X] T114 [P] Security hardening: CSP headers, CORS configuration, rate limiting review, input sanitization audit per Constitution III and research.md OWASP analysis

### End-to-End Validation

- [X] T115 E2E: quickstart.md 10 validation scenarios in tests/e2e/quickstart.spec.ts — end-to-end: superadmin init → institution setup → user creation → authentication → authorization → student/teacher/parent management → parent portal access; covers all 10 scenarios from quickstart.md sequentially
- [ ] T116 Performance validation per NFR-006 and SC-010 — measure and verify: < 200ms p95 for read operations, < 500ms p95 for write operations; identify and address bottlenecks; document methodology and baseline metrics

### Pending Decisions (non-blocking for v1 — must be resolved before production)

- [ ] T117 Resolve pending decision: audit retention policy per contracts/audit.md Retención section — requires legal review (Ley 29733, normativa educativa peruana); determine archival/partitioning strategy; records are immutable (never deleted); **blocks**: production deployment, not v1 development
- [ ] T118 Resolve pending decisions PEN-001 through PEN-005 per spec.md — PEN-001: StudentProfile.gender configurable catalog; PEN-002: document validation rules per type; PEN-003: permisos específicos por rol para módulos futuros (spec.md §PEN-003); PEN-004: múltiples tutores por grupo de tutoría — default v1: máximo uno vigente por grupo y periodo (spec.md §PEN-004); PEN-005: asignación institucional de personal administrativo a niveles/áreas (spec.md §PEN-005); each PEN requires institutional confirmation — MUST NOT be resolved unilaterally during implementation; **blocks**: none (defaults/optionality already in place for v1)
- [ ] T119 Verify on_leave operational permissions per `data-model.md` Teacher/Staff status machine — define exactly which permissions are restricted during `on_leave` status (profile retains account access but operational permissions limited); ensure canPerform (T069) handles this status correctly; **blocks**: implementation of on_leave-specific permission restrictions MUST NOT proceed until an institutional policy for `on_leave` is approved; default for v1: canPerform treats `on_leave` as a valid active-like state (account access preserved, no operational restrictions) until policy is defined
- [X] T120 Establish performance validation methodology and benchmarking per plan.md Performance Goals — define measurement approach (load testing tool, test data volume, scenarios), establish baselines, document acceptable thresholds per NFR-006 and SC-010; **blocks**: T116 (performance validation execution)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Stories (Phase 3–11)**: All depend on Foundational phase completion
  - P1 stories proceed sequentially: US-1 → US-2 → US-3 (each builds on prior)
  - US-8 (P3 business, technical enabler) proceeds after US-3: requires institution (US-1)
  - P2 stories can proceed in parallel after US-8 + US-4 completion (if staffed)
  - US-9 (P3) depends on US-7 (needs authorized links)
- **Polish (Phase 12)**: Depends on all desired user stories being complete

### User Story Dependencies

```text
Phase 1: Setup ─────────────────────────────────────────────────────────┐
Phase 2: Foundational (incl. basic canPerform, test infra) ────────────┤
                                                                        │
Phase 3:  US-1 (Institution + Init) ────────────────────────────────────┤
Phase 4:  US-2 (Auth) ──────────────── depends on US-1 (needs users) ──┤
Phase 5:  US-3 (Accounts + Email Retry) ── depends on US-2 (auth) ─────┤
                                                                        │
Phase 6:  US-8 (Periods) ─── technical enabler, depends on US-1 ───────┤
                                                                        │
Phase 7:  US-4 (Authorization) ──── depends on US-3 (needs accounts) ──┤
Phase 8:  US-5 (Students) ───────── depends on US-1 (sections),        │
          │                          US-3 (persons), US-4 (canPerform), │
          │                          US-8 (active period for T081)      │
Phase 9:  US-6 (Teachers) ───────── depends on US-1 (sections),        │
          │                          US-3 (persons), US-4 (canPerform), │
          │                          US-8 (active period for T091)      │
Phase 10: US-7 (Parents) ────────── depends on US-5 (needs students),  │
          │                          US-3 (needs accounts)              │
Phase 11: US-9 (Parent Portal) ──── depends on US-7 (needs links)     │
                                                                        │
Phase 12: Polish ───────────────────────────────────────────────────────┘
```

### Critical Dependency Resolutions (corrected from v1)

1. **protectedAction (T020)** depends on session middleware (T018), basic canPerform (T019), and audit service (T017) — all in Foundational phase. Resolved: basic canPerform moved to Foundational.
2. **US-8 repositioned** (Phase 6) before US-5/US-6: section association (T081) and teacher section assignment (T091) require an active academic period. Business priority (P3) is preserved; execution order reflects technical dependency.
3. **Email retry job (T052)** moved from Polish to US-3 (Phase 5): required before validating US-2/US-3 email delivery flows.
4. **Institution management requires auth**: Server Actions in US-1 (T031) use protectedAction (T020), which requires session middleware (T018) and basic canPerform (T019) — both completed in Foundational.

### Within Each User Story

- Validators/types BEFORE services (services depend on validated input schemas)
- Services before server actions (actions depend on services)
- Server actions before pages (pages depend on actions)
- Core CRUD before complex operations (create before status changes)
- Tests AFTER implementation within each story
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel (T002–T005, T007)
- Foundational tasks [P] Group A: T011–T016, T021, T023 (all independent after T008–T010)
- Foundational tasks [P] Group B: T017, T018, T019 (all need T011, touch different files — parallel with each other and with T022, T024)
- Foundational sequential: T020 (needs T017, T018, T019)
- After P1 completion + US-8 + US-4, remaining P2 stories (US-5, US-6) can run in parallel by different developers
- Within each story, tasks marked [P] can run in parallel
- Test tasks [P] within each story can run in parallel with each other

---

## Parallel Examples

### Phase 2: Foundational

```text
# After T008-T010 (schema + migration + seed) complete:

Group A (parallel):
T011: Prisma singleton client     | T012: Password hashing
T013: Token utilities             | T014: Constant-time comparison
T015: Error types                 | T016: Email adapter
T021: shadcn/ui setup             | T023: Test DB setup

# After Group A completes:

Group B (parallel):
T017: audit.log service           | T018: Session middleware
T019: Basic canPerform            | T022: Base layout (needs T021)
T024: DB constraint tests (needs T023)

# After Group B completes:

Sequential:
T020: protectedAction (needs T017 + T018 + T019)
```

### Phase 3: User Story 1

```text
# T025 (validators) first, then:

T026: initializeSuperAdmin        → sequential (needs T025 auth validators)
T027: institution services        → sequential (needs T025 institution validators)

# After T027:
T028: Education levels service    | T029: Grades service
T030: Sections service            | (all [P] — different files)

# Then sequential:
T031: Server Actions + init page
T032: Institution management pages

# Then tests (parallel with each other):
T033: Unit tests                  | T034: Integration test
```

### P2 Stories: Parallel Team Strategy

```text
# After US-3 (Phase 5) and US-8 (Phase 6) complete:

Sequential prerequisite:
US-4: Authorization (Phase 7) — enhanced canPerform required by US-5/US-6

# After US-4 completes, teams can run in parallel:

Team A                              Team B
──────                              ──────
US-5: Students (Phase 8)            US-6: Teachers (Phase 9)

# Then:
US-7: Parents (Phase 10) — needs US-5

# Then converge:
US-9: Parent Portal (Phase 11)
Polish (Phase 12)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1 (Institution + Superadmin)
4. **STOP and VALIDATE**: Verify institution creation, hierarchical structure, superadmin flow; run T033 + T034
5. Deploy/demo if ready

### Incremental Delivery

1. Setup + Foundational → Foundation ready (incl. basic canPerform, test infra)
2. Add US-1 → Test → **MVP!** (institution configurable)
3. Add US-2 → Test (T043-T045) → Authentication working
4. Add US-3 → Test (T056-T058) → Full account lifecycle + email retry
5. Add US-8 → Test (T065-T066) → Periods ready (enables associations)
6. Add US-4 → Test (T075-T076) → Authorization with profile status gate
7. Add US-5 + US-6 → Test (T085-T086, T095-T096) → Student/teacher management + section associations
8. Add US-7 → Test (T103-T104) → Parent linking
9. Add US-9 → Test (T108-T109) → Parent portal end-to-end
10. Polish → Final validation (T112, T115, T116)

### Single Developer Strategy

Follow phases sequentially in the order listed:

1. Setup → Foundational (incl. T024 DB constraint verification)
2. US-1 → US-2 → US-3 (P1 stories in order, with email retry in US-3)
3. US-8 (periods — technical enabler for associations)
4. US-4 (authorization — enhanced canPerform)
5. US-5 → US-6 (student/teacher management with section associations)
6. US-7 → US-9 (parent linking + portal)
7. Polish (audit integrity, quickstart E2E, performance, pending decisions)

---

## Parallelization Corrections (from v1)

| Original | Issue | Correction |
|----------|-------|------------|
| T055 [P] (updateStudentProfile) | Same file as T054 (createStudentProfile) in student.ts | T079 NOT marked [P] — sequential after T078 |
| T076/T077 (period services) | Both in period.ts | T061 NOT marked [P] — sequential after T060 |
| T017 (protectedAction) | Depended on T018 (session) and T046 (canPerform in US-4) | T020 depends on T017 (audit), T018 (session), T019 (basic canPerform) — all in Foundational |
| Parallel strategy (P2) | US-5 shown parallel with US-4 but US-5 depends on US-4 (canPerform) | US-4 completes sequentially before US-5/US-6 can start in parallel |

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks within the same parallel group
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable (see per-phase "Verifiable Checkpoint Criteria")
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- FR-DOC-007 (profile/account independence) affects US-4 (canPerform T069), US-6 (status changes T090), US-3 (account deactivation T050): verify cross-story coherence
- Email idempotency strategy: `idempotency_key` is generated ONCE per EmailDelivery record and remains STABLE across retries of the same delivery (T052); new logical deliveries (T051 resendActivationEmail) create new EmailDelivery records with new keys
- Constrained fields reference `data-model.md` as canonical source; task descriptions cite `Entity.field` without restating unchanged constraints
- Business priority vs. execution order: US-8 is P3 by business priority but positioned at Phase 6 as technical enabler
- Pending decisions (T117–T120) are non-blocking for v1 development but must be resolved before production deployment
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
