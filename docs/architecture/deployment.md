# Diagrama de despliegue — Intranet Educativa

## Flujo de red

```
Usuario (navegador)
    │
    │ HTTPS (TLS 1.3)
    ▼
┌──────────────────────────────────┐
│          CLOUDFLARE              │
│  Dominio: intranet.sistema...    │
│  ┌────────────────────────────┐  │
│  │ DNS: CNAME → vercel-dns    │  │
│  │ Proxy: DNS Only (gris)     │  │
│  │ SSL: gestionado por Vercel │  │
│  │ Cache: delegado a Vercel   │  │
│  └────────────────────────────┘  │
└──────────────┬───────────────────┘
               │
               ▼
┌──────────────────────────────────┐
│           VERCEL                 │
│  Proyecto: intranet-educativa    │
│  Framework: Next.js 15           │
│  Region: iad1 (US East)         │
│  ┌────────────────────────────┐  │
│  │ Edge Network               │  │
│  │  ├─ TLS termination        │  │
│  │  ├─ Static asset serving   │  │
│  │  └─ Function routing       │  │
│  ├────────────────────────────┤  │
│  │ Middleware (Edge Runtime)   │  │
│  │  ├─ Auth gate              │  │
│  │  ├─ Security headers       │  │
│  │  └─ Redirect unauth → /login│ │
│  ├────────────────────────────┤  │
│  │ Serverless Functions       │  │
│  │  ├─ Server Components      │  │
│  │  ├─ Server Actions         │  │
│  │  └─ API Routes             │  │
│  └────────────────────────────┘  │
│                                  │
│  Variables de entorno:           │
│  - DATABASE_URL (encrypted)      │
│  - SESSION_SECRET (encrypted)    │
│  - INIT_SECRET (encrypted)       │
│  - EMAIL_TOKEN_KEY (encrypted)   │
│  - RESEND_API_KEY (encrypted)    │
│  - BASE_URL                      │
└──────────────┬───────────────────┘
               │
               │ PostgreSQL wire protocol
               │ (TLS, connection pooled)
               ▼
┌──────────────────────────────────┐
│          SUPABASE                │
│  Org: UNSCH                      │
│  Proyecto: Intranet Educativa    │
│  Region: East US (N. Virginia)   │
│  Compute: Nano (Free)            │
│  ┌────────────────────────────┐  │
│  │ Supavisor Session Pooler   │  │
│  │  Puerto: 5432               │  │
│  │  → DATABASE_URL             │  │
│  ├────────────────────────────┤  │
│  │ Direct Connection           │  │
│  │  → DIRECT_URL               │  │
│  │  Usado por: prisma migrate  │  │
│  ├────────────────────────────┤  │
│  │ Base de datos: postgres     │  │
│  │                             │  │
│  │ Configuración:              │  │
│  │  ├─ Data API: desactivada   │  │
│  │  ├─ RLS: habilitado (28     │  │
│  │  │   políticas permisivas)  │  │
│  │  ├─ Rol: intranet_app      │  │
│  │  │   (NOSUPERUSER,NOBYPASS) │  │
│  │  ├─ Auth Supabase: no usado │  │
│  │  └─ Trigger audit inmutable │  │
│  └────────────────────────────┘  │
└──────────────────────────────────┘
```

## CI/CD

```
GitHub (push a 001-fundamentos-intranet)
    │
    ▼
┌──────────────────────────────────┐
│        GITHUB ACTIONS            │
│  ┌────────────────────────────┐  │
│  │ lint-and-typecheck         │  │
│  │  tsc + eslint + prettier   │  │
│  ├────────────────────────────┤  │
│  │ unit-tests                 │  │
│  │  vitest (426 pruebas)      │  │
│  ├────────────────────────────┤  │
│  │ integration-tests          │  │
│  │  vitest (247 pruebas)      │  │
│  │  + PostgreSQL 16 service   │  │
│  ├────────────────────────────┤  │
│  │ e2e-tests                  │  │
│  │  playwright (63 pruebas)   │  │
│  │  + PostgreSQL 16 service   │  │
│  ├────────────────────────────┤  │
│  │ build                      │  │
│  │  next build (validación)   │  │
│  └────────────────────────────┘  │
│               │ ✓ 5 jobs pass    │
│  ┌────────────▼───────────────┐  │
│  │ deploy                     │  │
│  │  vercel@69.2.0             │  │
│  │  vercel pull (vinculación) │  │
│  │  vercel deploy --prod      │  │
│  │  token: project-scoped     │  │
│  │  concurrency: 1            │  │
│  └────────────────────────────┘  │
└──────────────┬───────────────────┘
               │ ✓ Producción
               ▼
┌──────────────────────────────────┐
│     VERCEL (producción)          │
│  Proyecto: intranet-educativa    │
│  Build con env vars de prod      │
│  Sin migraciones automáticas     │
└──────────────────────────────────┘
```

### Rollback

Para revertir a un despliegue anterior estable:

1. Acceder a [vercel.com](https://vercel.com) → proyecto `intranet-educativa` → Deployments.
2. Localizar el despliegue estable anterior.
3. Hacer clic en los tres puntos (⋮) → **Promote to Production**.
4. Vercel redirige el tráfico inmediatamente al despliegue seleccionado.

Alternativamente, mediante CLI:

```bash
vercel promote <DEPLOYMENT_URL> --yes
```

### Vercel CLI y tokens project-scoped

El token de despliegue (`vcp_`) está restringido al proyecto `intranet-educativa`.
Los tokens project-scoped no permiten acceder a `GET /v2/user`, lo cual causa
que Vercel CLI ≤ 54.x falle con "Could not retrieve Project Settings".
La versión 69.2.0 resuelve esta incompatibilidad.

## Estrategia de caché

| Recurso            | Cache-Control                                  | Dónde                               |
| ------------------ | ---------------------------------------------- | ----------------------------------- |
| `/_next/static/*`  | `public, max-age=31536000, immutable`          | Vercel CDN + Cloudflare + navegador |
| `/favicon.ico`     | `public, max-age=86400, s-w-r=604800`          | Vercel CDN + navegador              |
| Rutas autenticadas | `no-store, no-cache, must-revalidate, private` | Middleware                          |
| Server Actions     | `no-store` (implícito POST)                    | Next.js                             |
| API Routes         | `no-store, private`                            | Middleware                          |

## Costos (plan gratuito)

| Servicio        | Límite                                 | Uso estimado               |
| --------------- | -------------------------------------- | -------------------------- |
| Vercel Hobby    | 100 GB bandwidth, 100 hrs serverless   | < 5%                       |
| Supabase Free   | 500 MB storage, 2 projects             | < 10%                      |
| Cloudflare Free | Unlimited DNS, 100K workers (no usado) | < 1%                       |
| Resend Free     | 100 emails/día, 3000/mes               | < 20%                      |
| GitHub Actions  | 2000 min/mes (privado)                 | ~15% (~10 min × 30 pushes) |
