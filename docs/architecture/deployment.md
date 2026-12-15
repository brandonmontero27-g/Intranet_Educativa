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
GitHub (push/PR)
    │
    ▼
┌──────────────────────────────────┐
│        GITHUB ACTIONS            │
│  ┌────────────────────────────┐  │
│  │ lint-and-typecheck         │  │
│  │  tsc + eslint + prettier   │  │
│  ├────────────────────────────┤  │
│  │ unit-tests                 │  │
│  │  vitest (sin DB)           │  │
│  ├────────────────────────────┤  │
│  │ integration-tests          │  │
│  │  vitest + PostgreSQL 16    │  │
│  │  (service container)       │  │
│  ├────────────────────────────┤  │
│  │ e2e-tests                  │  │
│  │  playwright + chromium     │  │
│  │  + PostgreSQL 16           │  │
│  ├────────────────────────────┤  │
│  │ build                      │  │
│  │  next build (validation)   │  │
│  └────────────────────────────┘  │
└──────────────┬───────────────────┘
               │ ✓ All pass
               ▼
┌──────────────────────────────────┐
│     VERCEL (deploy CLI)          │
│  Trigger: vercel --prod (CLI)    │
│  Nota: repo privado en Hobby     │
│  no admite integración GitHub    │
└──────────────────────────────────┘
```

## Estrategia de caché

| Recurso            | Cache-Control                                  | Dónde                               |
| ------------------ | ---------------------------------------------- | ----------------------------------- |
| `/_next/static/*`  | `public, max-age=31536000, immutable`          | Vercel CDN + Cloudflare + navegador |
| `/favicon.ico`     | `public, max-age=86400, s-w-r=604800`          | Vercel CDN + navegador              |
| Rutas autenticadas | `no-store, no-cache, must-revalidate, private` | Middleware                          |
| Server Actions     | `no-store` (implícito POST)                    | Next.js                             |
| API Routes         | `no-store, private`                            | Middleware                          |

## Costos (plan gratuito)

| Servicio        | Límite                                 | Uso estimado |
| --------------- | -------------------------------------- | ------------ |
| Vercel Hobby    | 100 GB bandwidth, 100 hrs serverless   | < 5%         |
| Supabase Free   | 500 MB storage, 2 projects             | < 10%        |
| Cloudflare Free | Unlimited DNS, 100K workers (no usado) | < 1%         |
| Resend Free     | 100 emails/día, 3000/mes               | < 20%        |
| GitHub Actions  | 2000 min/mes                           | < 10%        |
