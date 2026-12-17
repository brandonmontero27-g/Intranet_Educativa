<p align="center">
  <img src="docs/assets/readme/banner.svg" alt="Intranet Educativa Integral" width="900"/>
</p>

<p align="center">
  <strong>Sistema de gestion academica integral con arquitectura monolitica modular</strong><br/>
  Desarrollo basado en especificaciones · 736 pruebas automatizadas · CI/CD con despliegue a produccion
</p>

<p align="center">
  <a href="https://intranet.sistemainstitucioneducativa.stream">
    <img src="https://img.shields.io/badge/Produccion-intranet.sistemainstitucioneducativa.stream-0f172a?style=flat-square&logo=vercel&logoColor=white" alt="Produccion"/>
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 15"/>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19"/>
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5"/>
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4"/>
  <img src="https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 6"/>
  <img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17"/>
  <img src="https://img.shields.io/badge/Supabase-Free-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase"/>
  <img src="https://img.shields.io/badge/Vercel-Hobby-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel"/>
  <img src="https://img.shields.io/badge/Vitest-3-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest 3"/>
  <img src="https://img.shields.io/badge/Playwright-1-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright"/>
  <img src="https://img.shields.io/badge/k6-0.56-7D64FF?style=flat-square&logo=k6&logoColor=white" alt="k6"/>
  <img src="https://img.shields.io/badge/GitHub_Actions-CI/CD-2088FF?style=flat-square&logo=githubactions&logoColor=white" alt="GitHub Actions"/>
</p>

<br/>

<table>
<tr>
<td align="center"><strong>71</strong><br/>Requerimientos<br/>funcionales</td>
<td align="center"><strong>7</strong><br/>Requerimientos<br/>no funcionales</td>
<td align="center"><strong>9</strong><br/>Historias de<br/>usuario</td>
<td align="center"><strong>736</strong><br/>Pruebas<br/>automatizadas</td>
<td align="center"><strong>26</strong><br/>Modelos<br/>de datos</td>
<td align="center"><strong>8</strong><br/>Roles</td>
<td align="center"><strong>34</strong><br/>Permisos</td>
<td align="center"><strong>6</strong><br/>Jobs<br/>CI/CD</td>
</tr>
</table>

---

## Indice

1. [Presentacion del proyecto](#presentacion-del-proyecto)
2. [Aplicacion en produccion](#aplicacion-en-produccion)
3. [Funcionalidades](#funcionalidades)
4. [Stack tecnologico](#stack-tecnologico)
5. [Arquitectura del sistema](#arquitectura-del-sistema)
6. [Metodologia de desarrollo](#metodologia-de-desarrollo)
7. [Seguridad y privacidad](#seguridad-y-privacidad)
8. [Escalabilidad e infraestructura](#escalabilidad-e-infraestructura)
9. [Pruebas y calidad del software](#pruebas-y-calidad-del-software)
10. [CI/CD](#cicd)
11. [Estructura del proyecto](#estructura-del-proyecto)
12. [Instalacion local](#instalacion-local)
13. [Documentacion](#documentacion)
14. [Autor](#autor)

---

## Presentacion del proyecto

Las instituciones educativas peruanas gestionan sus procesos academicos de forma manual o con herramientas desconectadas: hojas de calculo, registros en papel y comunicaciones informales. Esto genera duplicidad de datos, falta de trazabilidad y errores en la gestion de matriculas.

La **Intranet Educativa Integral** resuelve esta problematica centralizando la gestion academica en una plataforma web segura. Implementa un modelo de identidad que separa la persona fisica de sus perfiles institucionales y su cuenta de acceso, un sistema de autorizacion contextual basado en roles y permisos granulares, y auditoria transaccional inmutable de todas las operaciones.

El sistema esta construido como aplicacion **monolitica modular** con Next.js 15 (App Router) y 10 modulos de dominio, desplegado en infraestructura serverless gratuita.

---

## Aplicacion en produccion

<p align="center">
  <a href="https://intranet.sistemainstitucioneducativa.stream">
    <strong>https://intranet.sistemainstitucioneducativa.stream</strong>
  </a>
</p>

| Servicio | Funcion | Plan |
|---|---|---|
| Vercel | Hosting, CDN, TLS (Let's Encrypt) | Hobby (gratuito) |
| Supabase | PostgreSQL 17 administrado | Free Tier |
| Cloudflare | DNS (modo DNS Only) | Free |
| Resend | Email transaccional | Free (100/dia) |
| GitHub Actions | CI/CD automatizado | Free (2000 min/mes) |

---

## Funcionalidades

| Modulo | Descripcion |
|---|---|
| **Autenticacion** | Login con Argon2id, bloqueo progresivo, activacion por email, recuperacion de acceso |
| **Identidad** | Registro de personas, busqueda por documento, vinculacion con perfiles institucionales |
| **Estudiantes** | CRUD de perfiles, asignacion a grado y seccion, estados de matricula |
| **Docentes** | CRUD de perfiles, asignacion a grados, estados activo/inactivo/licencia |
| **Personal administrativo** | CRUD de perfiles de staff con vinculacion a persona |
| **Apoderados** | CRUD de perfiles, solicitud de vinculacion con estudiantes, portal de apoderado |
| **Institucion** | Configuracion institucional, niveles educativos, grados, secciones |
| **Periodos** | Periodos academicos, subperiodos, maquina de estados (planificado, activo, cerrado) |
| **Roles y permisos** | 8 roles del sistema, 34 permisos granulares, `canPerform` contextual |
| **Auditoria** | Log inmutable con trigger PostgreSQL, consulta y filtrado de registros |

---

## Stack tecnologico

| Capa | Tecnologia | Version | Funcion |
|---|---|---|---|
| Framework | Next.js (App Router) | 15.x | Server Components, Server Actions, Middleware Edge |
| UI | React | 19.x | Interfaz de usuario con componentes |
| Lenguaje | TypeScript | 5.x (strict) | Tipado estatico en todo el proyecto |
| Estilos | Tailwind CSS | 4.x | Estilos utilitarios y responsive |
| Componentes | shadcn/ui + @base-ui/react | --- | Componentes accesibles con ARIA |
| ORM | Prisma | 6.x | Modelado de datos, migraciones, consultas tipadas |
| Base de datos | PostgreSQL | 17 | Almacenamiento relacional (Supabase) |
| Pooling | Supavisor | --- | Session pooler para conexiones PostgreSQL |
| Hashing | @node-rs/argon2 | 2.x | Hashing de contrasenas con Argon2id |
| Email | Resend SDK | 4.x | Emails transaccionales (activacion, recuperacion) |
| Hosting | Vercel | Hobby | CDN, TLS, serverless functions |
| DNS | Cloudflare | Free | Resolucion DNS |
| Testing | Vitest + Playwright + k6 | 3.x / 1.x / 0.56 | Unit, integracion, E2E, rendimiento |
| CI/CD | GitHub Actions | --- | Pipeline automatizado con 6 jobs |

---

## Arquitectura del sistema

Arquitectura **monolitica modular** con 10 modulos de dominio, capa de infraestructura compartida y App Router como capa de presentacion.

```mermaid
graph TD
    subgraph Clientes
        B[Navegador Desktop/Movil]
    end

    subgraph "Cloudflare — DNS Only"
        CF[DNS: intranet.sistemainstitucioneducativa.stream<br/>CNAME → cname.vercel-dns.com]
    end

    subgraph "Vercel — Hobby"
        VE[Edge Network<br/>CDN / TLS Let's Encrypt]
        MW[Middleware Edge<br/>Auth gate + Security headers]
        SF[Serverless Functions<br/>Server Components / Server Actions]
    end

    subgraph "Supabase — Free Tier"
        SP[Supavisor Session Pooler]
        PG[(PostgreSQL 17<br/>East US / N. Virginia)]
    end

    subgraph "GitHub Actions"
        CI[CI/CD Pipeline<br/>6 jobs automatizados]
    end

    B -->|HTTPS| CF
    CF -->|CNAME| VE
    VE --> MW
    MW --> SF
    SF -->|PostgreSQL wire protocol<br/>TLS, pooled| SP
    SP --> PG
    CI -->|vercel deploy --prod| VE
```

### Modulos de dominio

```mermaid
graph TB
    subgraph "Next.js App Router"
        subgraph "Presentacion"
            AUTH["(auth)/ — Login, Activacion"]
            DASH["(dashboard)/ — Vistas protegidas"]
        end

        subgraph "Infraestructura — src/lib/"
            DB[db/client]
            SEC[security/ — hash, token]
            ACTIONS[actions/ — protectedAction]
        end

        subgraph "Dominio — src/modules/"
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
    AUTHM --> DB
    STUD --> DB
    TEACH --> DB
```

### Modelo de identidad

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

Una persona tiene un unico registro de identidad. Los perfiles institucionales (estudiante, docente, staff, apoderado) referencian a la persona sin duplicar datos. Una persona tiene como maximo una cuenta de usuario, independientemente de la cantidad de perfiles.

### Diagramas C4

Los diagramas C4 de contexto, contenedores y componentes se encuentran en la documentacion de arquitectura:

- [Arquitectura de alto nivel](docs/architecture/high-level.md) — diagramas C4 nivel 1 y 2, flujo de autenticacion
- [Arquitectura de bajo nivel](docs/architecture/low-level.md) — modelo de datos completo, patrones, estructura

---

## Metodologia de desarrollo

El proyecto fue desarrollado siguiendo **Specification-Driven Development (SDD)** con las siguientes herramientas:

| Herramienta | Funcion |
|---|---|
| **GitHub Spec Kit** | Framework SDD para especificacion, planificacion y seguimiento de tareas |
| **Claude Code** | Asistente de desarrollo para implementacion, testing y documentacion tecnica |

### Artefactos SDD

| Artefacto | Contenido |
|---|---|
| `spec.md` | 71 requerimientos funcionales, 7 NFR, 11 criterios de exito |
| `plan.md` | Stack tecnologico, decisiones de arquitectura, estructura de archivos |
| `tasks.md` | 120 tareas (T001–T120), 116 completadas (96.7%) |
| `data-model.md` | 26 modelos, 10 enums, relaciones y restricciones |
| `research.md` | Analisis de alternativas y decisiones tecnicas |
| `constitution.md` | 9 principios de gobernanza del proyecto |
| `contracts/` | 8 contratos de modulo (validators, services, actions) |

### Progreso

```
Completadas  ████████████████████████████████████████████████░░  116/120 (96.7%)
```

Tareas pendientes: T116 (rendimiento parcial), T117 (informe), T118 (diapositivas), T119 (defensa).

---

## Seguridad y privacidad

| Medida | Implementacion |
|---|---|
| Autenticacion | Cookie HttpOnly + Secure + SameSite, hashing Argon2id |
| Bloqueo de cuenta | Progresivo: 1 min, 5 min, 15 min tras 5 intentos fallidos |
| Autorizacion | `canPerform` contextual con profile status gate |
| CSRF | Server Actions con POST implicito |
| XSS | React escaping + Content Security Policy |
| HSTS | `Strict-Transport-Security: max-age=31536000` |
| Frame protection | `X-Frame-Options: DENY` |
| Cache | `no-store, private` para respuestas autenticadas |
| Auditoria | Log inmutable, transaccional, trigger PostgreSQL |
| Tokens de email | Cifrado AES-256-GCM |
| Rol de BD | `intranet_app` con NOSUPERUSER, NOBYPASSRLS |
| RLS | 28 politicas permisivas en Supabase |
| Inicializacion | Advisory lock + Serializable + constant-time comparison |

```mermaid
sequenceDiagram
    participant B as Navegador
    participant MW as Middleware
    participant PA as protectedAction
    participant CP as canPerform
    participant DB as PostgreSQL

    B->>MW: Request (cookie session_token)
    alt Sin cookie
        MW-->>B: 307 → /login
    else Con cookie
        MW->>PA: protectedAction(schema, permission)
        PA->>DB: getSession(tokenHash)
        PA->>CP: canPerform(session, permission)
        alt Autorizado
            PA->>DB: Operacion + audit.log(tx)
            PA-->>B: Resultado
        else Denegado
            PA-->>B: Error 403
        end
    end
```

---

## Escalabilidad e infraestructura

### Mecanismos implementados

| Mecanismo | Proposito |
|---|---|
| Server Components | Reducir JS enviado al cliente |
| Edge Middleware | Auth gate sin cold start de funcion |
| Paginacion en queries | Limitar datos por request |
| Connection pooling (Supavisor) | Reutilizar conexiones PostgreSQL |
| Indices y parciales en BD | Acelerar busquedas frecuentes |
| Cache `immutable` en estaticos | Servir desde CDN sin hit al origin |
| `force-dynamic` en dashboard | Evaluar sesion en cada request |

### DNS, CDN y cache

| Servicio | Responsabilidad |
|---|---|
| **Cloudflare** | Resolucion DNS (modo DNS Only, sin proxy) |
| **Vercel Edge Network** | CDN (~300 PoPs), terminacion TLS (Let's Encrypt), cache de borde |

| Recurso | Cache-Control |
|---|---|
| `/_next/static/*` | `public, max-age=31536000, immutable` |
| Rutas autenticadas | `no-store, no-cache, must-revalidate, private` |
| Server Actions | `no-store` (POST implicito) |

### Capacidades del proveedor (no validadas por el equipo)

| Proveedor | Plan | Capacidad declarada |
|---|---|---|
| Vercel | Hobby | Auto-scaling serverless, CDN ~300 PoPs, 100 GB bandwidth/mes |
| Supabase | Free | Nano compute, 500 MB storage, 200 conexiones directas |

### Escalado futuro (no implementado)

Las siguientes estrategias estan disenadas pero **no desplegadas**: plan Pro de Supabase, particionamiento de `audit_logs`, vistas materializadas, ISR. No se representan como infraestructura activa.

---

## Pruebas y calidad del software

<table>
<tr>
<td align="center"><strong>426</strong><br/>unitarias<br/>(Vitest)</td>
<td align="center"><strong>247</strong><br/>integracion<br/>(Vitest + PostgreSQL)</td>
<td align="center"><strong>63</strong><br/>E2E<br/>(Playwright)</td>
<td align="center"><strong>736</strong><br/>total</td>
</tr>
</table>

| Tipo | Framework | Cantidad | Base de datos | CI |
|---|---|---|---|---|
| Unitarias | Vitest 3 | 426 | Mock / aislado | Pass |
| Integracion | Vitest 3 | 247 | PostgreSQL 16 real (puerto 5433) | Pass |
| E2E | Playwright 1 | 63 | PostgreSQL 16 real (puerto 5433) | Pass |

**Cobertura**: auth, identity, students, teachers, parents, institution, periods, authorization, audit, tutoring.

### Pruebas de rendimiento (k6)

| Fase | Descripcion | VUs | Requests | Errores | Thresholds |
|---|---|---|---|---|---|
| 1 | Paginas publicas, local | 10 | 2,448 | 0% | Pass |
| 2 | Smoke produccion (Vercel) | 3 | 13 (abort) | 0% | Fail |
| 3a | Reads autenticados, local | 10 | 1,687 | 0% | Pass |
| 3b | Reads bajo carga, local | 50 | 10,201 | 0% | Parcial |

**Fase 3b** (prueba principal — 50 VUs, 140s):

| Metrica | avg | p(95) | p(99) | max |
|---|---|---|---|---|
| `read_duration` | 180.88ms | 380.78ms | 633.61ms | 2,360ms |
| Throughput | ~72 req/s | Checks | 100% | Errores: 0% |

> Las pruebas se ejecutaron con una BD con datos minimos (~40 registros). Los resultados constituyen una linea base, no una proyeccion de rendimiento en produccion. Documentacion completa en [performance.md](docs/architecture/performance.md).

---

## CI/CD

Pipeline de **6 jobs** en GitHub Actions, activado en cada push a `001-fundamentos-intranet`:

```mermaid
graph TD
    PUSH[git push] --> LINT
    PUSH --> UT
    PUSH --> IT
    PUSH --> E2E
    PUSH --> BUILD

    LINT[lint-and-typecheck<br/>tsc + eslint + prettier]
    UT[unit-tests<br/>Vitest · 426 pruebas]
    IT[integration-tests<br/>Vitest · 247 pruebas<br/>+ PostgreSQL 16]
    E2E[e2e-tests<br/>Playwright · 63 pruebas<br/>+ PostgreSQL 16]
    BUILD[build<br/>next build]

    LINT --> DEPLOY
    UT --> DEPLOY
    IT --> DEPLOY
    E2E --> DEPLOY
    BUILD --> DEPLOY

    DEPLOY[deploy<br/>vercel CLI v69.2.0 --prod]
```

| Ultima ejecucion exitosa | |
|---|---|
| Run #24 · Commit `c34d84c` | 6/6 jobs green · 5 min 27 s |

---

## Estructura del proyecto

```
src/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Layout publico
│   │   ├── login/
│   │   ├── activar-cuenta/
│   │   └── recuperar-acceso/
│   ├── (dashboard)/              # Layout protegido
│   │   ├── dashboard/
│   │   ├── estudiantes/
│   │   ├── docentes/
│   │   ├── padres/
│   │   ├── periodos/
│   │   ├── usuarios/
│   │   ├── roles/
│   │   └── auditoria/
│   └── api/init/                 # Inicializacion institucional
├── components/                   # Sidebar, Header, shadcn/ui
├── lib/                          # DB, security, email, auth
├── modules/                      # 10 modulos de dominio
│   ├── auth/
│   ├── identity/
│   ├── students/
│   ├── teachers/
│   ├── parents/
│   ├── institution/
│   ├── academic-periods/
│   ├── authorization/
│   ├── audit/
│   └── tutoring/
├── middleware.ts                  # Auth gate + security headers
└── prisma/
    └── schema.prisma             # 26 modelos, 10 enums, 600 lineas

tests/
├── unit/                         # 426 pruebas (Vitest)
├── integration/                  # 247 pruebas (Vitest + PostgreSQL)
├── e2e/                          # 63 pruebas (Playwright)
└── performance/                  # k6 (4 fases)

specs/001-fundamentos-intranet/   # Artefactos SDD
docs/architecture/                # Documentacion tecnica
```

---

## Instalacion local

### Requisitos

- Node.js 22 LTS
- Docker
- npm

### Configuracion

```bash
# Clonar e instalar
git clone https://github.com/brandonmontero27-g/Intranet_Educativa.git
cd Intranet_Educativa
npm install

# Iniciar PostgreSQL
docker compose up -d

# Configurar variables de entorno
cp .env.example .env
# Completar valores (ver docs/setup.md)

# Preparar base de datos
npx prisma generate --schema=src/prisma/schema.prisma
npm run db:roles:pre
DATABASE_URL="$DATABASE_URL_MIGRATIONS" npm run db:migrate:deploy
npm run db:roles:post
npm run db:seed

# Iniciar
npm run dev
```

### Verificacion

```bash
npm run typecheck     # TypeScript strict
npm run lint          # ESLint
npm run format:check  # Prettier
npm test              # Vitest (unit + integracion)
npm run test:e2e      # Playwright
npm run build         # Next.js production build
```

Procedimiento detallado en [docs/setup.md](docs/setup.md).

---

## Documentacion

| Documento | Contenido |
|---|---|
| [high-level.md](docs/architecture/high-level.md) | Arquitectura general, diagramas C4, flujo de autenticacion |
| [low-level.md](docs/architecture/low-level.md) | Stack, modelo de datos, patrones clave |
| [scalability.md](docs/architecture/scalability.md) | Escalabilidad frontend, backend y BD |
| [dns-cdn.md](docs/architecture/dns-cdn.md) | DNS, CDN y certificados |
| [cache-strategy.md](docs/architecture/cache-strategy.md) | Estrategia de cache por recurso |
| [deployment.md](docs/architecture/deployment.md) | Despliegue, CI/CD, rollback |
| [performance.md](docs/architecture/performance.md) | Resultados k6 y Playwright |
| [final-compliance.md](docs/architecture/final-compliance.md) | Evaluacion de 16 criterios |
| [spec.md](specs/001-fundamentos-intranet/spec.md) | Especificacion completa (71 FR, 7 NFR, 9 US) |
| [tasks.md](specs/001-fundamentos-intranet/tasks.md) | 120 tareas de desarrollo |

---

## Autor

**Brandon Fernando Montero Gutierrez**

| | |
|---|---|
| Universidad | Universidad Nacional de San Cristobal de Huamanga |
| Facultad | Ingenieria de Minas, Geologia y Civil |
| Escuela | Ingenieria de Sistemas |
| Asignatura | Arquitectura de Software |
| Docente | Ing. Richard Zapata Casaverde |
| Semestre | 2026-II |

---

<p align="center">
  <a href="https://intranet.sistemainstitucioneducativa.stream">Aplicacion</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/brandonmontero27-g/Intranet_Educativa">Repositorio</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/architecture/final-compliance.md">Evaluacion de criterios</a>
</p>
