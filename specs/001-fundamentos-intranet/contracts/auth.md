# Contract: Authentication & Sessions

**Module**: auth | **Refs**: FR-AUT-001–014, FR-AUT-018

## Operations

### initializeSuperAdmin

Crea el primer superadministrador. FR-AUT-018.

- **Pre**: No existen cuentas en el sistema.
- **Input**: `{ initSecret, email, password, firstName, lastName, documentType, documentNumber, birthDate }`
- **Validation**: `initSecret` coincide con la variable de entorno `INIT_SECRET` (comparación constant-time); email válido; contraseña cumple política (FR-AUT-006); documento válido.
- **Output**: `{ success: true, userId }` o `{ success: false, error: 'SYSTEM_ALREADY_INITIALIZED' | 'INVALID_INIT_SECRET' }`
- **Side effects**: **Transaccional (serializable).** Adquiere advisory lock (`pg_advisory_xact_lock`) para garantizar exclusión mutua ante llamadas concurrentes. Verifica que no existen cuentas. Crea Person (sin institution_id — el superadmin es una entidad de nivel sistema, no vinculada a institución) + UserAccount (con password_hash, status = 'active') + rol Superadministrador. El mecanismo se deshabilita permanentemente al existir al menos una cuenta. Auditoría: operación de inicialización. Si algún paso falla, todos los cambios se revierten.
- **Auth**: Ninguna (protegida por `INIT_SECRET`; solo disponible si 0 cuentas existen).
- **Nota**: `INIT_SECRET` se define como variable de entorno durante el despliegue. Debe eliminarse o rotarse después de la inicialización exitosa. El superadmin puede posteriormente crear la institución via `createInstitution`. Una vez creada, el superadmin permanece como entidad de nivel sistema (Person.institution_id = NULL), lo que permite futura multiinstitucionalidad donde el superadmin gestiona todas las instituciones.
- **Concurrencia**: El advisory lock previene que dos solicitudes simultáneas creen dos superadministradores. Si una solicitud adquiere el lock y otra llega simultáneamente, la segunda espera y al verificar encontrará que ya existen cuentas → retorna `SYSTEM_ALREADY_INITIALIZED`.

### login

Inicia sesión. FR-AUT-005, FR-AUT-012, FR-AUT-013.

- **Input**: `{ email, password }`
- **Validation**: Email formato válido; password no vacío.
- **Output**: `{ success: true }` (cookie de sesión seteada) o `{ success: false, error: 'INVALID_CREDENTIALS' }`
- **Behavior**:
  - Mensaje genérico idéntico para todos los fallos (email inexistente, contraseña incorrecta, cuenta desactivada, cuenta pendiente).
  - Rate limiting: tras N intentos fallidos → bloqueo temporal progresivo.
  - Registra intento en LoginAttempt (éxito o fallo) con IP.
- **Auth**: Pública.

### logout

Cierra sesión. FR-AUT-009.

- **Input**: Ninguno (sesión actual).
- **Output**: `{ success: true }`
- **Side effects**: Invalida sesión en BD; elimina cookie.
- **Auth**: Sesión activa.

### requestPasswordReset

Solicita recuperación de contraseña. FR-AUT-010.

- **Input**: `{ email }`
- **Output**: `{ success: true }` (siempre, sin confirmar/negar existencia).
- **Behavior**: Si el email existe y cuenta activa → genera token + envía correo con reintentos (FR-AUT-010). Si no existe → no hace nada (no revela).
- **Auth**: Pública.

### resetPassword

Establece nueva contraseña con token. FR-AUT-010, FR-AUT-011.

- **Input**: `{ token, newPassword }`
- **Validation**: Token válido y no expirado; contraseña cumple política.
- **Output**: `{ success: true }` o `{ success: false, error: 'TOKEN_EXPIRED' | 'TOKEN_INVALID' }`
- **Side effects**: **Transaccional.** Consumo atómico del token: `UPDATE PasswordResetToken SET used_at = NOW() WHERE token_hash = SHA256(token) AND used_at IS NULL AND expires_at > NOW() RETURNING *`. Si RETURNING no retorna filas, el token ya fue consumido o expiró → error. Dentro de la misma transacción: actualiza password_hash; invalida todas las sesiones previas (FR-AUT-011); audit.log(tx). Esta atomicidad previene el consumo duplicado por solicitudes concurrentes.
- **Auth**: Pública (autenticado por token).

### activateAccount

Activa cuenta y establece contraseña. FR-AUT-004.

- **Input**: `{ token, password }`
- **Validation**: Token de activación válido y no expirado; contraseña cumple política.
- **Output**: `{ success: true }` o `{ success: false, error: 'TOKEN_EXPIRED' | 'TOKEN_INVALID' }`
- **Side effects**: **Transaccional.** Consumo atómico del token: `UPDATE UserAccount SET activation_token_hash = NULL, password_hash = newHash, status = 'active' WHERE activation_token_hash = SHA256(token) AND activation_expires_at > NOW() AND status = 'pending_activation' RETURNING *`. Si RETURNING no retorna filas, el token ya fue consumido, expiró, o la cuenta ya fue activada → error. audit.log(tx) dentro de la misma transacción. Establece `token_payload_encrypted = NULL` en EmailDelivery correspondiente.
- **Auth**: Pública (autenticado por token).

### resendActivationEmail

Reenvío manual de correo de activación. FR-AUT-004 (clarificación #5).

- **Input**: `{ userId }`
- **Validation**: Cuenta existe y está en estado pending_activation.
- **Output**: `{ success: true }` o `{ success: false, error }`.
- **Auth**: Administrador autorizado.
