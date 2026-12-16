# Arquitectura de alto nivel — Intranet Educativa

## Visión general

Sistema de gestión académica construido como aplicación web monolítica modular
con Next.js 15 (App Router), desplegado en infraestructura serverless.

```mermaid
graph TD
    subgraph Clientes
        B[Navegador Desktop/Móvil]
    end

    subgraph "Cloudflare (DNS Only)"
        CF[DNS: intranet.sistemainstitucioneducativa.stream<br/>CNAME → vercel-dns-017.com]
    end

    subgraph "Vercel (Hobby)"
        VE[Edge Network<br/>CDN / TLS Let's Encrypt]
        MW[Middleware<br/>Auth gate + Security headers]
        SF[Serverless Functions<br/>Server Components / Actions]
    end

    subgraph "Supabase (Free Tier)"
        SP[Supavisor Session Pooler :5432]
        PG[(PostgreSQL 17<br/>East US / N. Virginia)]
    end

    B -->|HTTPS| CF
    CF -->|CNAME| VE
    VE --> MW
    MW --> SF
    SF -->|PostgreSQL wire protocol<br/>TLS, pooled| SP
    SP --> PG
```

### Diagrama ASCII (referencia)

```
Navegador (HTTPS)
    │
    ▼
Cloudflare (DNS Only — solo resolución DNS, no proxy)
    │ CNAME → vercel-dns
    ▼
Vercel Edge Network (CDN, TLS, caché de estáticos)
    │
    ▼
Middleware (auth gate, security headers)
    │
    ▼
Serverless Functions (Server Components, Server Actions)
    │ PostgreSQL wire protocol (TLS, pooled)
    ▼
Supabase (Supavisor → PostgreSQL 17)
```

## Servicios externos

| Servicio       | Propósito                         | Plan                |
| -------------- | --------------------------------- | ------------------- |
| Vercel         | Hosting, CDN, TLS, caché de borde | Hobby (gratis)      |
| Supabase       | PostgreSQL administrado           | Free Tier           |
| Cloudflare     | DNS y gestión del dominio         | Free                |
| Resend         | Email transaccional               | Free (100/día)      |
| GitHub Actions | CI/CD                             | Free (2000 min/mes) |

**Nota**: Cloudflare opera en modo DNS Only (nube gris). No actúa como CDN,
proxy ni WAF para este subdominio. La CDN y protección contra abuso las
proporciona Vercel Edge Network.

## Modelo de identidad

```mermaid
erDiagram
    Person ||--o{ StudentProfile : tiene
    Person ||--o{ TeacherProfile : tiene
    Person ||--o{ StaffProfile : tiene
    Person ||--o{ ParentProfile : tiene
    Person ||--o| UserAccount : tiene
    UserAccount ||--o{ UserRole : asigna
    UserRole }o--|| Role : referencia
    Role ||--o{ RolePermission : otorga
    RolePermission }o--|| Permission : referencia
```

### Diagrama simplificado

```
Person (1) ──→ (N) Perfiles Institucionales ──→ (0..1) UserAccount
                   │
                   ├── StudentProfile
                   ├── TeacherProfile
                   ├── StaffProfile
                   └── ParentProfile
```

Una persona tiene un único registro de identidad. Los perfiles institucionales
referencian a la persona, no duplican sus datos. Una persona tiene como máximo
una cuenta de usuario (FR-AUT-016), independiente de la cantidad de perfiles.

## Flujo de autenticación y autorización

```mermaid
sequenceDiagram
    participant B as Navegador
    participant MW as Middleware
    participant SA as Server Action
    participant PA as protectedAction
    participant CP as canPerform
    participant DB as PostgreSQL

    B->>MW: Request (cookie session_token)
    MW->>MW: ¿Cookie existe?
    alt Sin cookie
        MW-->>B: 307 → /login
    else Con cookie
        MW->>SA: Forward request
        SA->>PA: protectedAction(schema, permission)
        PA->>DB: getSession(tokenHash)
        DB-->>PA: Session + User + Roles
        PA->>PA: Zod.parse(input)
        PA->>CP: canPerform(session, permission, context)
        CP->>CP: Profile status gate
        CP->>CP: Role permissions check
        alt Autorizado
            CP-->>PA: {allowed: true}
            PA->>DB: Ejecutar operación + audit.log(tx)
            PA-->>B: Resultado
        else Denegado
            CP-->>PA: {allowed: false, reason}
            PA-->>B: Error 403
        end
    end
```

## Monolito modular

```mermaid
graph TB
    subgraph "Next.js App Router"
        subgraph "Capa de presentación"
            AUTH["(auth)/ — Login, Activación, Recuperación"]
            DASH["(dashboard)/ — Vistas protegidas"]
        end

        subgraph "Capa de infraestructura (src/lib/)"
            DB[db/client]
            SEC[security/ — hash, token, constant-time]
            EMAIL[email/ — adapter, retry]
            ACTIONS[actions/ — protectedAction, session]
        end

        subgraph "Capa de dominio (src/modules/)"
            INST[institution]
            AUTHM[auth]
            IDENT[identity]
            AUTHZ[authorization]
            STUD[students]
            TEACH[teachers]
            PAR[parents]
            PERIOD[periods]
            AUDIT[audit]
            TUTOR[tutoring]
        end
    end

    DASH --> ACTIONS
    AUTH --> AUTHM
    ACTIONS --> AUTHZ
    ACTIONS --> AUDIT
    INST --> DB
    AUTHM --> DB
    STUD --> DB
    TEACH --> DB
    PAR --> DB
```

## Estrategia de caché

```mermaid
graph LR
    subgraph "Navegador"
        ST["Estáticos: immutable, 1 año"]
        FAV["Favicon: 24h + s-w-r 7d"]
        DYN["Dinámicos: no-store, private"]
    end

    subgraph "Vercel Edge"
        VEC["CDN: estáticos cacheados"]
        VED["Dinámicos: sin caché"]
    end

    subgraph "Next.js"
        FD["force-dynamic en dashboard"]
        NS["fetch: no-store (default Next 15)"]
    end

    ST --> VEC
    DYN --> VED
    VED --> FD
```

**Nota**: las redirecciones 307 del middleware llevan `Cache-Control: public,
max-age=0, must-revalidate` (Vercel default), no `no-store`. No expone datos
sensibles (body vacío, solo `Location`).
