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

### 2. Crear proyecto en Neon

1. Ir a [console.neon.tech](https://console.neon.tech)
2. Crear cuenta (Sign up with GitHub recomendado)
3. Create Project:
   - Name: `intranet-educativa`
   - Region: `AWS US East (Ohio)` — más cercana a Vercel iad1
   - PostgreSQL version: 16
4. Copiar las connection strings:
   - **Pooled** → para `DATABASE_URL`
   - **Direct** → para `DIRECT_URL` y `DATABASE_URL_MIGRATIONS`

### 3. Ejecutar migraciones en Neon

```bash
# Desde el directorio del proyecto
DIRECT_URL="<direct_string>" DATABASE_URL="<pooled_string>" npx prisma migrate deploy
```

### 4. Configurar roles restringidos

```bash
DATABASE_URL_MIGRATIONS="<direct_string>" DATABASE_URL="<pooled_string>" npx tsx scripts/setup-db-roles.ts
```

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
- `DATABASE_URL`: connection string pooled de Neon
- `DIRECT_URL`: connection string directa de Neon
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
   - Proxy status: Proxied (nube naranja)
3. Verificar SSL/TLS → Full (strict)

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

| Bloque | Acción requerida | Bloqueante |
|--------|-----------------|------------|
| Neon | Crear cuenta y proyecto | Requiere autenticación manual |
| Vercel | `vercel login` | Token expirado/inválido |
| Cloudflare DNS | Agregar CNAME | Requiere acceso al dashboard |
| Resend | Obtener API key | Requiere cuenta verificada |
| Inicialización | POST /api/init | Requiere despliegue activo |
