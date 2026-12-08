# Quickstart Validation Guide

**Feature**: 001-fundamentos-intranet | **Date**: 2026-11-28

## Prerequisites

1. **Node.js 22 LTS** instalado
2. **PostgreSQL 16** en ejecución (local o Docker)
3. **Resend API key** configurada (o mock para desarrollo)
4. Variables de entorno configuradas:
   ```text
   DATABASE_URL=postgresql://user:pass@localhost:5432/intranet_educativa
   RESEND_API_KEY=re_xxxx (o RE_MOCK=true para desarrollo)
   SESSION_SECRET=<random-32-bytes>
   APP_URL=http://localhost:3000
   ```

## Setup Commands

```bash
# Clonar e instalar
npm install

# Configurar base de datos
npx prisma migrate dev
npx prisma db seed   # Crea roles de referencia inicial

# Iniciar desarrollo
npm run dev           # → http://localhost:3000
```

## Validation Scenarios

Cada escenario valida un flujo end-to-end de la especificación. Los escenarios
están ordenados por dependencia (cada uno asume que los anteriores se completaron).

---

### Scenario 1: Inicialización del superadministrador (US-1 prerequisite)

**Valida**: FR-AUT-018, SC-001

**Steps**:
1. Acceder a `APP_URL` con la base de datos vacía (sin cuentas).
2. El sistema muestra el formulario de inicialización.
3. Completar: nombre, apellidos, tipo documento (DNI), número, fecha nacimiento, email, contraseña.
4. Enviar formulario.

**Expected**:
- Cuenta de superadministrador creada en estado activo.
- Mecanismo de inicialización deshabilitado permanentemente.
- Redirige al panel de administración.
- Si se accede nuevamente a la ruta de inicialización → error "sistema ya inicializado".
- Registro en auditoría: `system.initialize`.

---

### Scenario 2: Configuración institucional completa (US-1, SC-001)

**Valida**: FR-INS-001–006, FR-INS-010

**Steps**:
1. Como superadministrador, ir a Institución → Registrar.
2. Completar datos: nombre "I.E. San Martín", código modular "0123456", dirección, teléfonos, email.
3. Configurar niveles: habilitar Inicial, Primaria, Secundaria.
4. Crear grados: Inicial (3, 4, 5 años); Primaria (1°–6°); Secundaria (1°–5°).
5. Crear secciones: "A" y "B" para cada grado.
6. Intentar crear grado duplicado en Primaria ("1°").
7. Intentar crear sección en grado de nivel deshabilitado (deshabilitar Inicial, luego crear sección).

**Expected**:
- Institución registrada con identificador único.
- Jerarquía completa: 3 niveles → 14 grados → 28 secciones.
- Paso 6: error "grado ya existe".
- Paso 7: error "nivel deshabilitado".
- Tiempo total < 15 minutos (SC-001).

---

### Scenario 3: Periodo académico y subperiodos (US-8)

**Valida**: FR-INS-007–009

**Steps**:
1. Crear periodo académico "2027" con fechas 2027-03-01 a 2027-12-20.
2. Activar el periodo.
3. Crear 4 bimestres con fechas no solapadas dentro del periodo.
4. Intentar crear bimestre con fechas que se solapan con otro.
5. Intentar crear otro periodo y activarlo (con el anterior aún activo).

**Expected**:
- Periodo creado en estado 'planned', luego activado.
- 4 subperiodos creados correctamente.
- Paso 4: error "fechas se solapan".
- Paso 5: error "ya existe un periodo activo".

---

### Scenario 4: Creación de cuentas y activación (US-3, SC-002)

**Valida**: FR-AUT-001–004, FR-AUT-015–017

**Steps**:
1. Registrar persona: "María García", DNI "12345678", nacimiento 1985-05-15.
2. Crear perfil de docente para María: especialidad "Matemática".
3. Crear cuenta de acceso para María con email "maria@example.com" y rol Docente.
4. Verificar que se envió correo de activación (o revisar mock).
5. Usar token de activación para establecer contraseña.
6. Intentar crear otra cuenta con el mismo email.

**Expected**:
- Persona creada; perfil de docente vinculado.
- Cuenta en estado `pending_activation`.
- Correo enviado (con reintentos si falla).
- Tras activación: cuenta en estado `active`, login exitoso.
- Paso 6: error "email ya existe".
- Tiempo de activación < 3 minutos (SC-002).

---

### Scenario 5: Login, seguridad y sesiones (US-2)

**Valida**: FR-AUT-005, FR-AUT-007–013

**Steps**:
1. Login con credenciales correctas de María.
2. Login con contraseña incorrecta.
3. Login con email inexistente.
4. Login con cuenta desactivada (desactivar María primero, intentar login).
5. Superar límite de intentos fallidos (N intentos rápidos).
6. Logout exitoso.
7. Intentar acceder a ruta protegida sin sesión.

**Expected**:
- Paso 1: sesión establecida; redirect a panel.
- Pasos 2–4: mismo mensaje genérico de error (sin revelar causa).
- Paso 5: bloqueo temporal; registro del evento.
- Paso 6: sesión invalidada; redirect a login.
- Paso 7: redirect a login.
- Todos los intentos registrados en LoginAttempt con IP.

---

### Scenario 6: Roles y autorización contextual (US-4, SC-008)

**Valida**: FR-ROL-001–008

**Steps**:
1. Asignar María como docente de sección 4° "A" Primaria (periodo activo).
2. Como María, consultar lista de estudiantes de 4° "A" → acceso permitido.
3. Como María, intentar consultar 4° "B" → acceso denegado.
4. Asignar a María rol adicional "Padre" (vinculándola a un estudiante en 5° "A").
5. Como María con roles Docente+Padre: consultar estudiante de 5° "A" (hijo) → acceso permitido.
6. Como María con roles Docente+Padre: consultar estudiante de 5° "B" (ni su sección ni su hijo) → acceso denegado.
7. Intentar revocar el último rol de María (cuenta activa).

**Expected**:
- Pasos 2–3: acceso contextual correcto.
- Pasos 5–6: roles no se unen; cada contexto evaluado independientemente.
- Paso 7: error "no se puede revocar último rol de cuenta activa" (FR-ROL-006).
- Auditoría de asignación/revocación de roles (FR-ROL-005).

---

### Scenario 7: Expediente de estudiante y asociación (US-5, SC-003)

**Valida**: FR-EST-001–009

**Steps**:
1. Registrar persona "Juan Pérez", partida nacimiento "PNA-001", nacimiento 2015-03-10.
2. Crear perfil de estudiante: género masculino, dirección, contacto emergencia.
3. Asociar Juan a 3° "A" Primaria (periodo activo).
4. Consultar expediente como docente de 3° "A" → datos básicos visibles.
5. Consultar como docente de 3° "B" → acceso denegado.
6. Reasignar Juan de 3° "A" a 3° "B" con motivo.
7. Verificar historial de asociaciones.
8. Cambiar estado de Juan a "retirado" con motivo.

**Expected**:
- Código de estudiante generado automáticamente (FR-EST-002).
- Asociación creada en periodo activo.
- Paso 5: acceso denegado (SC-008).
- Paso 6: asociación anterior cerrada con fecha/motivo; nueva creada.
- Paso 7: historial con ambas asociaciones y motivo de reasignación.
- Paso 8: estado cambiado; asociación vigente cerrada automáticamente con motivo "retiro" (FR-EST-005, clarificación #2). Auditoría.
- Tiempo total < 5 minutos (SC-003).

---

### Scenario 8: Vinculación padre-estudiante (US-7, US-9, SC-005, SC-006)

**Valida**: FR-APO-001–009, FR-SEG-005–006

**Steps**:
1. Registrar persona "Ana López", DNI "87654321", como padre/apoderado.
2. Solicitar vinculación Ana → Juan (tipo: madre).
3. Revisar y aprobar vinculación.
4. Como Ana (con cuenta activa), consultar portal de padres → ve a Juan.
5. Como Ana, intentar acceder a otro estudiante no vinculado → denegado.
6. Como Ana, intentar buscar estudiante por DNI o código → no permitido.
7. Revocar vinculación Ana → Juan con motivo.
8. Como Ana, consultar portal → ya no ve a Juan.

**Expected**:
- Vinculación sigue ciclo: requested → under_review → authorized.
- Paso 4: acceso correcto, < 3 clics (SC-005).
- Pasos 5–6: 0% éxito (SC-006); no revela información de otros estudiantes.
- Paso 7: acceso inmediatamente restringido; historial conservado.
- Auditoría de cada transición de estado del vínculo.

---

### Scenario 9: Persona multi-perfil y unicidad de documento (US-3)

**Valida**: FR-AUT-015–017, FR-AUT-019, SC-007

**Steps**:
1. Ana López ya existe como padre. Registrar perfil docente para Ana (mismo DNI).
2. Verificar que no se duplicó la persona; nuevo perfil vinculado a persona existente.
3. Intentar registrar otra persona con DNI "87654321" → debe detectar coincidencia.
4. Actualizar documento de Juan: de partida nacimiento "PNA-001" a DNI "11223344".
5. Intentar actualizar documento de Juan a un número ya registrado en otra persona.

**Expected**:
- Paso 1: perfil docente vinculado a persona existente (FR-AUT-017). Una sola persona con dos perfiles.
- Paso 3: sistema vincula a persona existente (SC-007).
- Paso 4: documento actualizado; auditoría con valores anterior/nuevo y motivo.
- Paso 5: error "documento ya existe en otra persona" sin revelar datos de la otra persona.

---

### Scenario 10: Cierre de periodo y auto-finalización (US-8)

**Valida**: FR-INS-009

**Steps**:
1. Verificar que existen asignaciones vigentes: docente en sección, tutor en grupo, estudiante en sección.
2. Cerrar el periodo académico activo.
3. Verificar estado de todas las asignaciones.

**Expected**:
- Todas las asignaciones y asociaciones vigentes del periodo → finalizadas automáticamente.
- Fecha de finalización = fecha de cierre del periodo.
- Motivo = "cierre de periodo académico".
- Periodo en estado 'closed'.
- Auditoría de cierre con conteo de finalizaciones.

---

## Test Commands

```bash
# Unit tests
npx vitest run

# Integration tests (requires DB)
npx vitest run --config vitest.integration.config.ts

# E2E tests (requires running app)
npx playwright test

# Specific test suite
npx vitest run tests/unit/auth/
npx playwright test tests/e2e/login.spec.ts
```

## Verification Checklist

- [ ] Superadministrador inicializado; mecanismo deshabilitado post-uso
- [ ] Institución con jerarquía completa (niveles → grados → secciones)
- [ ] Periodo académico activo con subperiodos
- [ ] Cuentas creadas, activadas y funcionales
- [ ] Login seguro con mensajes genéricos y rate limiting
- [ ] Roles asignados con autorización contextual verificada
- [ ] Estudiantes registrados y asociados a secciones
- [ ] Vinculación padre-estudiante con ciclo de vida completo
- [ ] Multi-perfil funcional (persona con >1 perfil institucional)
- [ ] Cierre de periodo auto-finaliza asignaciones
- [ ] Auditoría inmutable con todos los campos requeridos
- [ ] Cambio de estado de estudiante auto-cierra asociación
- [ ] Acceso denegado a información no autorizada en 100% de intentos
