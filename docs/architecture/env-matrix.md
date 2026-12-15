# Matriz de variables de entorno — Intranet Educativa

## Variables por contexto

| Variable                  | Dev            | Test           | Build          | Prod                   | Migr            | Mail     | Requerida    |
| ------------------------- | -------------- | -------------- | -------------- | ---------------------- | --------------- | -------- | ------------ |
| `DATABASE_URL`            | local:5432     | local:5433     | placeholder    | Supabase session :5432 | —               | —        | Sí           |
| `DIRECT_URL`              | —              | —              | —              | Supabase direct        | —               | —        | Prod only    |
| `DATABASE_URL_TEST`       | —              | local:5433     | —              | —                      | —               | —        | Test only    |
| `DATABASE_URL_MIGRATIONS` | local:5432     | —              | —              | —                      | Supabase direct | —        | Migr only    |
| `SESSION_SECRET`          | dev value      | test value     | placeholder    | **secreto**            | —               | —        | Sí           |
| `INIT_SECRET`             | dev value      | test value     | placeholder    | **secreto**            | —               | —        | Sí           |
| `EMAIL_TOKEN_KEY`         | dev value      | test value     | placeholder    | **secreto**            | —               | —        | Sí           |
| `RESEND_API_KEY`          | —              | —              | —              | **secreto**            | —               | re_...   | Mail only    |
| `EMAIL_FROM`              | —              | —              | —              | —                      | —               | verified | No (default) |
| `RETRY_INTERVAL_MS`       | 300000         | —              | —              | —                      | —               | 300000   | No (default) |
| `BASE_URL`                | localhost:3000 | localhost:3000 | localhost:3000 | URL prod               | —               | —        | No (default) |
| `APP_URL`                 | localhost:3000 | —              | —              | URL prod               | —               | —        | No (default) |
| `NODE_ENV`                | development    | test           | production     | production             | —               | —        | Auto         |

## Detalles de cada variable

### DATABASE_URL

- **Uso**: Prisma Client — todas las consultas de la aplicación
- **Formato**: `postgresql://user:pass@host:port/db?sslmode=require`
- **En Supabase**: usar **session mode pooler** (puerto 5432, NO 6543)
- **En Vercel**: configurar como Environment Variable (encrypted)
- **NUNCA** debe apuntar a la DB de test en producción

### DIRECT_URL

- **Uso**: Prisma — migraciones y operaciones que requieren conexión directa
- **Formato**: `postgresql://user:pass@host:port/db?sslmode=require`
- **En Supabase**: usar session mode pooler o conexión directa
- **Solo requerida en producción** (en dev, Prisma usa DATABASE_URL)

### DATABASE_URL_TEST

- **Uso**: Suite de integración (Vitest)
- **NUNCA debe apuntar a producción**
- **En CI**: PostgreSQL service container en puerto 5433

### DATABASE_URL_MIGRATIONS

- **Uso**: Script `setup-db-roles.ts`
- **Requiere**: rol con privilegios CREATE ROLE, GRANT
- **En Supabase**: usar la connection string del usuario postgres del proyecto

### SESSION_SECRET

- **Uso**: Reservado — no utilizado actualmente por el código
- **Nota**: La gestión de sesiones usa tokens aleatorios almacenados en DB con hash SHA-256, no cookies firmadas con HMAC. Esta variable se mantiene por compatibilidad futura.
- **Requisito**: string aleatorio, mínimo 32 caracteres
- **Generación**: `openssl rand -hex 32`

### INIT_SECRET

- **Uso**: POST /api/init — crea superadministrador inicial
- **Requisito**: string aleatorio, usar una sola vez
- **Post-inicialización**: rotar o eliminar

### EMAIL_TOKEN_KEY

- **Uso**: Cifrado AES-256-GCM de tokens de activación y reset
- **Requisito**: 32 bytes en hexadecimal (64 caracteres hex)
- **Generación**: `openssl rand -hex 32`

### RESEND_API_KEY

- **Uso**: API de Resend para envío de emails transaccionales
- **Formato**: `re_...`
- **Plan gratuito**: 100 emails/día, 3000/mes

### BASE_URL / APP_URL

- **Uso**: URLs en emails (activación, reset de contraseña)
- **En producción**: `https://intranet.sistemainstitucioneducativa.stream`
- **Nota**: `APP_URL` es alias usado por `password-reset.ts`; mantener sincronizado con `BASE_URL`

## Configuración en Vercel

```
Vercel Dashboard → Project Settings → Environment Variables

Nombre                  | Entorno      | Tipo
DATABASE_URL            | Production   | Encrypted
DIRECT_URL              | Production   | Encrypted
SESSION_SECRET          | Production   | Encrypted
INIT_SECRET             | Production   | Encrypted
EMAIL_TOKEN_KEY         | Production   | Encrypted
RESEND_API_KEY          | Production   | Encrypted
BASE_URL                | Production   | Plain
APP_URL                 | Production   | Plain
```
