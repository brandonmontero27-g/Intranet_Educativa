# Instrucciones de reproducción de base de datos — Intranet Educativa

## Requisitos previos

- PostgreSQL 16+ (local o Neon)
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

## 2. Producción (Neon)

### 2.1 Crear proyecto en Neon

1. Crear cuenta en [neon.tech](https://neon.tech)
2. Crear proyecto: `intranet-educativa`
3. Región: `aws-us-east-1` (cercana a Vercel)
4. PostgreSQL 16

### 2.2 Obtener connection strings

Desde el dashboard de Neon:

- **Pooled** (para DATABASE_URL):
  `postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech:5432/intranet_educativa?sslmode=require`

- **Direct** (para DIRECT_URL):
  `postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech:5432/intranet_educativa?sslmode=require`
  (seleccionar "Direct connection" en el dropdown)

### 2.3 Ejecutar migraciones

```bash
DATABASE_URL="<pooled_string>" DIRECT_URL="<direct_string>" npx prisma migrate deploy
```

### 2.4 Configurar roles restringidos

```bash
DATABASE_URL_MIGRATIONS="<direct_string_owner>" DATABASE_URL="<pooled_string>" npx tsx scripts/setup-db-roles.ts
```

**Nota**: En Neon Free, el usuario del proyecto es el owner. `setup-db-roles.ts`
necesita este usuario para CREATE ROLE y GRANT. El rol `intranet_app` creado
tendrá privilegios restringidos.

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

Neon Free incluye:
- Point-in-time recovery (últimos 7 días)
- Respaldo automático

Para respaldo manual:

```bash
pg_dump "<connection_string>" > backup_$(date +%Y%m%d).sql
```
