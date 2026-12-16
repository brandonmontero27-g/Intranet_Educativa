# Estrategia de caché — Intranet Educativa

## Principio general

**Denegación por defecto**: todas las respuestas HTTP de rutas autenticadas
llevan `Cache-Control: no-store, no-cache, must-revalidate, private`.

Las excepciones se aplican exclusivamente a recursos públicos, estáticos
y no sensibles, delimitados por ruta.

## Capas de caché

```
Navegador → Vercel Edge Network → Serverless Function → Supabase
```

**Nota**: Cloudflare opera en modo DNS Only (nube gris) y no participa como
capa de caché. La CDN y caché de borde son responsabilidad exclusiva de
Vercel Edge Network.

### 1. Navegador

| Recurso            | Header                                | Comportamiento                 |
| ------------------ | ------------------------------------- | ------------------------------ |
| `/_next/static/*`  | `public, max-age=31536000, immutable` | Nunca revalida; hash en nombre |
| `/favicon.ico`     | `public, max-age=86400, s-w-r=604800` | Revalida diario                |
| Rutas autenticadas | `no-store, private`                   | Nunca cachea                   |

### 2. Vercel Edge Network

| Recurso               | Comportamiento                                   |
| --------------------- | ------------------------------------------------ |
| `/_next/static/*`     | Cachea en edge con `immutable` (CDN global)      |
| `/favicon.ico`        | Cachea en edge (PRERENDER)                       |
| HTML dinámico         | NO cachea (no-store)                             |
| Server Actions (POST) | NO cachea (método POST)                          |
| ISR                   | No configurado (todas las páginas son dinámicas) |
| Functions             | Sin caché de función                             |

### 3. Next.js (aplicación)

| Mecanismo       | Estado                                    |
| --------------- | ----------------------------------------- |
| `force-dynamic` | Activo en todas las páginas del dashboard |
| `revalidate`    | No configurado (sin ISR)                  |
| `fetch` cache   | Default: no-store (Next.js 15)            |
| Server Actions  | POST implícito, sin caché                 |

## Lo que NUNCA se cachea públicamente

- Sesiones y cookies de autenticación
- Respuestas de Server Actions
- Datos de expedientes estudiantiles
- Portal de apoderados
- Registros de auditoría
- Datos personales (persona, perfiles)
- Respuestas de búsqueda
- API /api/init

## Invalidación

- **Estáticos**: no requieren invalidación (hash en filename)
- **Favicon**: TTL de 24h, stale-while-revalidate de 7 días
- **Cloudflare purge**: manual desde el dashboard si fuera necesario
- **Vercel**: cada deploy invalida todo el cache de edge

## Verificación

Para verificar los headers de caché:

```bash
# Recurso estático (debe tener cache público)
curl -I https://intranet.../\_next/static/chunks/main.js
# → Cache-Control: public, max-age=31536000, immutable

# Ruta autenticada (debe tener no-store)
curl -I https://intranet.../dashboard
# → Cache-Control: no-store, no-cache, must-revalidate, private

# Server Action (POST, sin caché)
curl -X POST -I https://intranet.../estudiantes
# → Sin Cache-Control público
```
