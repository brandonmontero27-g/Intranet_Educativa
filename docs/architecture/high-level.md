# Arquitectura de alto nivel — Intranet Educativa

## Visión general

Sistema de gestión académica construido como aplicación web monolítica con
Next.js 15 (App Router), desplegado en infraestructura serverless.

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENTES                                 │
│  Navegador (Desktop/Móvil) → HTTPS → Cloudflare CDN/DNS        │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                     CLOUDFLARE                                  │
│  DNS: intranet.sistemainstitucioneducativa.stream               │
│  HTTPS: gestionado por Vercel (Let's Encrypt)                   │
│  Modo: DNS Only (sin proxy de Cloudflare)                       │
│  CNAME: → 433007dc...vercel-dns-017.com                         │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      VERCEL                                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │ Edge Network │→ │  Middleware   │→ │  Serverless Functions │  │
│  │  (CDN/TLS)   │  │ (auth gate)  │  │  (Next.js App Router) │  │
│  └──────────────┘  └──────────────┘  └───────────┬──────────┘  │
│                                                   │             │
│  Funciones serverless:                            │             │
│  - Server Components (SSR)                        │             │
│  - Server Actions (mutaciones)                    │             │
│  - API Routes (/api/init, /api/webhooks)          │             │
└───────────────────────────────────────┬───────────┘─────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────┐
│                     SUPABASE                                    │
│  PostgreSQL 17 (managed, East US)                               │
│  ┌────────────┐  ┌──────────────┐                               │
│  │  Session    │  │  Direct       │                              │
│  │  Pooler     │  │  Connection   │                              │
│  │  :5432 (app)│  │  (migrations) │                              │
│  └────────────┘  └──────────────┘                               │
│                                                                 │
│  Características:                                               │
│  - Supavisor session mode (interactive transactions)            │
│  - Triggers de inmutabilidad de auditoría                       │
│  - Índices únicos parciales                                     │
│  - Bloqueos consultivos (advisory locks)                        │
│  - RLS habilitado con políticas permisivas para intranet_app    │
│  - Autorización contextual via canPerform (capa aplicación)     │
│  - Data API desactivada                                         │
└─────────────────────────────────────────────────────────────────┘
```

## Servicios externos

| Servicio       | Propósito               | Plan                |
| -------------- | ----------------------- | ------------------- |
| Vercel         | Hosting serverless      | Hobby (gratis)      |
| Supabase       | PostgreSQL administrado | Free Tier           |
| Cloudflare     | DNS, CDN, HTTPS         | Free                |
| Resend         | Email transaccional     | Free (100/día)      |
| GitHub Actions | CI/CD                   | Free (2000 min/mes) |

## Modelo de identidad

```
Person (1) ──→ (N) InstitutionalProfile ──→ (0..1) UserAccount
                   │
                   ├── StudentProfile
                   ├── TeacherProfile
                   ├── AdminStaffProfile
                   └── ParentProfile
```

## Flujo de autorización

```
Request → Middleware (sesión) → Server Action → protectedAction
  → Zod validation → canPerform(session, permission, context)
    → Profile status gate → Role permissions → ¿ALLOW/DENY?
```
