# Acciones manuales pendientes — Despliegue

## Bloqueos que requieren acción del usuario

### 1. Autenticación en Vercel CLI

```bash
vercel login
```

Una vez autenticado, vincular el proyecto:

```bash
cd Sistema_Matricula
vercel link
```

Seleccionar:

- Scope: tu cuenta personal
- Link to existing project: No (crear nuevo)
- Project name: intranet-educativa
- Framework: Next.js
- Build command: (default)
- Output directory: (default)

### 2. Configurar credenciales de Supabase

El proyecto ya existe en Supabase (Org: UNSCH, Proyecto: Intranet Educativa).

1. Ir a Supabase Dashboard → Project Settings → Database → Connection string
2. Copiar las cadenas de conexión:
   - **Session mode** (puerto 5432) → para `DATABASE_URL` y `DIRECT_URL`
   - **NO usar transaction mode** (puerto 6543) — incompatible con interactive transactions
3. Pegar en `.env.production.local` (ya creado, excluido de Git)

### 3. Ejecutar migraciones en Supabase

```bash
# Cargar variables de producción
set -a && source .env.production.local && set +a
npx prisma migrate deploy
```

### 4. Configurar roles y desactivar RLS

```bash
set -a && source .env.production.local && set +a
npx tsx scripts/setup-db-roles.ts
```

El script desactiva RLS en las tablas (la app usa canPerform, no RLS de PostgreSQL)
y aplica restricciones de auditoría si el rol `intranet_app` puede crearse.

### 5. Configurar variables en Vercel

```bash
# Después de vercel link
vercel env add DATABASE_URL production
vercel env add DIRECT_URL production
vercel env add SESSION_SECRET production
vercel env add INIT_SECRET production
vercel env add EMAIL_TOKEN_KEY production
vercel env add RESEND_API_KEY production
vercel env add BASE_URL production
vercel env add APP_URL production
```

Valores:

- `DATABASE_URL`: session mode pooler de Supabase (puerto 5432)
- `DIRECT_URL`: session mode pooler o conexión directa de Supabase
- `SESSION_SECRET`: `openssl rand -hex 32`
- `INIT_SECRET`: `openssl rand -hex 16`
- `EMAIL_TOKEN_KEY`: `openssl rand -hex 32`
- `RESEND_API_KEY`: obtener de [resend.com/api-keys](https://resend.com/api-keys)
- `BASE_URL`: `https://intranet.sistemainstitucioneducativa.stream`
- `APP_URL`: `https://intranet.sistemainstitucioneducativa.stream`

### 6. Desplegar

```bash
vercel --prod
```

### 7. Configurar dominio en Vercel

```bash
vercel domains add intranet.sistemainstitucioneducativa.stream
```

### 8. Configurar DNS en Cloudflare

1. Ir al dashboard de Cloudflare → sistemainstitucioneducativa.stream → DNS
2. Agregar registro:
   - Type: CNAME
   - Name: intranet
   - Target: cname.vercel-dns.com
   - Proxy status: DNS Only (nube gris)
3. Verificar que Vercel emita el certificado HTTPS (Let's Encrypt)

### 9. Inicializar la aplicación

```bash
curl -X POST https://intranet.sistemainstitucioneducativa.stream/api/init \
  -H "Content-Type: application/json" \
  -d '{
    "secret": "<INIT_SECRET usado en Vercel>",
    "institutionName": "Institución Educativa Demo",
    "adminEmail": "admin@demo.edu.pe",
    "adminPassword": "<contraseña_segura_de_al_menos_12_caracteres>",
    "adminFirstName": "Administrador",
    "adminLastName": "Sistema"
  }'
```

### 10. Verificar el despliegue

```bash
# Verificar HTTPS y headers
curl -I https://intranet.sistemainstitucioneducativa.stream

# Verificar login
curl -X POST https://intranet.sistemainstitucioneducativa.stream/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.edu.pe","password":"<contraseña>"}'
```

## Resumen de bloqueos

| Bloque         | Acción requerida                                 | Bloqueante                      |
| -------------- | ------------------------------------------------ | ------------------------------- |
| Supabase       | Configurar credenciales en .env.production.local | Requiere copiar desde dashboard |
| Vercel         | `vercel login`                                   | Token expirado/inválido         |
| Cloudflare DNS | Agregar CNAME                                    | Requiere acceso al dashboard    |
| Resend         | Obtener API key                                  | Requiere cuenta verificada      |
| Inicialización | POST /api/init                                   | Requiere despliegue activo      |
