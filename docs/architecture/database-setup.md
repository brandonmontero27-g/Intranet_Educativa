# Instrucciones de reproducción de base de datos — Intranet Educativa

## Requisitos previos

- PostgreSQL 15+ (local o Supabase)
- Node.js 22 LTS
- npm 10+

## 1. Desarrollo local

### 1.1 Crear base de datos

```bash
createdb intranet_educativa
createdb intranet_educativa_test  # para pruebas
```

### 1.2 Configurar variables

```bash
cp .env.example .env
# Editar .env con credenciales locales
```

### 1.3 Ejecutar migraciones

```bash
npx prisma migrate deploy
```

### 1.4 Configurar roles restringidos

```bash
npx tsx scripts/setup-db-roles.ts
```

Esto crea:

- `intranet_app`: rol de aplicación (SELECT, INSERT, UPDATE, DELETE excepto en audit_logs)
- Trigger de inmutabilidad en `audit_logs`
- Grants para esquemas y secuencias

### 1.5 Seed de demostración

```bash
npx prisma db seed
```

## 2. Producción (Supabase)

### 2.1 Proyecto en Supabase

Proyecto existente:

- Organización: UNSCH
- Proyecto: Intranet Educativa
- Región: East US (North Virginia)
- Compute: Nano (Free)
- Data API: desactivada
- Supabase Auth: no utilizado

### 2.2 Obtener connection strings

Desde Supabase Dashboard → Project Settings → Database → Connection string:

- **Session mode** (para DATABASE_URL, puerto 5432):
  `postgresql://postgres.[ref]:[password]@aws-0-us-east-1.pooler.supabase.com:5432/postgres`

- **Direct** (para DIRECT_URL):
  Misma connection string o conexión directa sin pooler.

**IMPORTANTE**: Usar **session mode** (puerto 5432), NO transaction mode (puerto 6543).
La aplicación usa interactive transactions y advisory locks que requieren
afinidad de conexión.

### 2.3 Ejecutar migraciones

```bash
# Cargar variables desde .env.production.local
set -a && source .env.production.local && set +a
npx prisma migrate deploy
```

### 2.4 Configurar roles y desactivar RLS

```bash
set -a && source .env.production.local && set +a
npx tsx scripts/setup-db-roles.ts
```

El script:

- Intenta crear el rol `intranet_app` (puede fallar en Supabase, se maneja)
- Desactiva RLS en todas las tablas (la app usa canPerform, no RLS)
- Aplica REVOKE en audit_logs si el rol existe

**Nota**: En Supabase Free, el usuario `postgres.[ref]` es el owner del proyecto.
Si CREATE ROLE no está disponible, la aplicación se conecta como el usuario
del proyecto y la inmutabilidad de auditoría se garantiza por el trigger.

### 2.5 Inicializar institución

Después del despliegue en Vercel:

```bash
curl -X POST https://intranet.sistemainstitucioneducativa.stream/api/init \
  -H "Content-Type: application/json" \
  -d '{
    "secret": "<INIT_SECRET>",
    "institutionName": "Institución Educativa Demo",
    "adminEmail": "admin@demo.edu.pe",
    "adminPassword": "<contraseña_segura>",
    "adminFirstName": "Administrador",
    "adminLastName": "Sistema"
  }'
```

## 3. Verificaciones de integridad

### 3.1 Trigger de inmutabilidad

```sql
-- Verificar que el trigger existe
SELECT tgname, tgrelid::regclass
FROM pg_trigger
WHERE tgname = 'prevent_audit_modification';
```

### 3.2 Índice parcial

```sql
-- Verificar índice de vínculos únicos
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'parent_student_links'
  AND indexdef LIKE '%WHERE%';
```

### 3.3 Roles

```sql
-- Verificar roles creados
SELECT rolname, rolcanlogin
FROM pg_roles
WHERE rolname LIKE 'intranet_%';

-- Verificar restricciones de auditoría
SELECT grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_name = 'audit_logs'
  AND grantee = 'intranet_app';
-- Debe tener SELECT e INSERT, NO UPDATE ni DELETE
```

## 4. Datos ficticios de demostración

El seed incluye exclusivamente datos ficticios:

- 1 institución ficticia
- 3 niveles educativos (Inicial, Primaria, Secundaria)
- 14 grados distribuidos por nivel
- 28 secciones (2 por grado)
- Usuarios administradores de demostración
- NO incluye datos personales reales

Para regenerar el seed en desarrollo:

```bash
npx prisma db seed
```

**NUNCA ejecutar seed en producción después de la inicialización.**

## 5. Respaldos

Supabase Free incluye:

- Point-in-time recovery (últimos 7 días)
- Respaldo automático diario

Para respaldo manual:

```bash
pg_dump "<connection_string>" > backup_$(date +%Y%m%d).sql
```
