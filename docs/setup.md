# Configuración del entorno de desarrollo

## Variables de entorno

Copiar `.env.example` a `.env` y completar los valores:

| Variable                  | Propósito                                                                | Ejemplo                                                                  |
| ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `DATABASE_URL`            | Conexión de la aplicación (rol `intranet_app`, privilegios restringidos) | `postgresql://intranet_app:<password>@localhost:5432/intranet_educativa` |
| `DATABASE_URL_MIGRATIONS` | Conexión para migraciones (superusuario `postgres`)                      | `postgresql://postgres:postgres@localhost:5432/intranet_educativa`       |
| `DATABASE_URL_TEST`       | Conexión para pruebas de integración (superusuario, puerto 5433)         | `postgresql://postgres:postgres@localhost:5433/intranet_educativa_test`  |
| `SESSION_SECRET`          | Secreto para firmar cookies de sesión (mín. 32 caracteres)               | —                                                                        |
| `INIT_SECRET`             | Secreto para inicialización del superadmin                               | —                                                                        |
| `EMAIL_TOKEN_KEY`         | Clave AES-256-GCM para cifrar tokens de email (hex, 32 bytes)            | —                                                                        |
| `RESEND_API_KEY`          | API key de Resend para emails transaccionales                            | —                                                                        |
| `BASE_URL`                | URL base de la aplicación                                                | `http://localhost:3000`                                                  |

## Diferencias entre credenciales

| Rol                | Usuario                                  | Propósito                                      | Privilegios                                                                                                               |
| ------------------ | ---------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Administrativo** | `postgres`                               | Crear/eliminar bases de datos, gestionar roles | Superusuario completo                                                                                                     |
| **Migraciones**    | `postgres` via `DATABASE_URL_MIGRATIONS` | Ejecutar `prisma migrate deploy`, crear tablas | DDL completo                                                                                                              |
| **Aplicación**     | `intranet_app` via `DATABASE_URL`        | Operaciones de la aplicación en runtime        | SELECT/INSERT/UPDATE/DELETE en tablas de negocio; solo SELECT/INSERT en `audit_logs`; solo SELECT en `_prisma_migrations` |

## Procedimiento de instalación

### 1. Iniciar PostgreSQL

```bash
docker compose up -d
```

Contenedores:

- `intranet-educativa-db` — desarrollo (127.0.0.1:5432)
- `intranet-educativa-db-test` — pruebas (127.0.0.1:5433)

### 2. Instalar dependencias

```bash
npm install
```

### 3. Generar Prisma Client

```bash
npx prisma generate --schema=src/prisma/schema.prisma
```

### 4. Aprovisionar rol de aplicación (pre-migración)

```bash
npm run db:roles:pre
```

Crea el rol `intranet_app` (o sincroniza la contraseña si ya existe) y concede CONNECT en la base de datos actual.

### 5. Aplicar migraciones

```bash
DATABASE_URL="$DATABASE_URL_MIGRATIONS" npm run db:migrate:deploy
```

Las migraciones se ejecutan con el superusuario (`postgres`), no con el rol de aplicación.

### 6. Aprovisionar privilegios (post-migración)

```bash
npm run db:roles:post
```

Concede privilegios sobre tablas y secuencias, configura privilegios por defecto para tablas futuras, y aplica restricciones en `audit_logs` y `_prisma_migrations`.

### 7. Seed (solo desarrollo)

```bash
npm run db:seed
```

Crea 8 roles del sistema, 34 permisos y la matriz de role-permissions.

### 8. Configuración del entorno de pruebas

```bash
# Aprovisionar rol en el contenedor de test
DATABASE_URL_MIGRATIONS="postgresql://postgres:postgres@localhost:5433/intranet_educativa_test" \
DATABASE_URL="postgresql://intranet_app:<password>@localhost:5433/intranet_educativa_test" \
npm run db:roles:pre

# Aplicar migraciones
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/intranet_educativa_test" \
npm run db:migrate:deploy

# Aprovisionar privilegios
DATABASE_URL_MIGRATIONS="postgresql://postgres:postgres@localhost:5433/intranet_educativa_test" \
DATABASE_URL="postgresql://intranet_app:<password>@localhost:5433/intranet_educativa_test" \
npm run db:roles:post
```

No ejecutar seed en el entorno de pruebas — los tests crean y limpian sus propios datos.

## Verificación

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run format:check  # Prettier
npm test              # Vitest (unit + integration)
npm run test:e2e      # Playwright
npm run build         # Next.js production build
```

## Riesgos pendientes (dependencias)

6 vulnerabilidades npm (1 moderate, 5 high) identificadas en dependencias. Registradas como riesgo pendiente para revisión antes de producción. No ejecutar `npm audit fix --force` sin evaluar breaking changes.
