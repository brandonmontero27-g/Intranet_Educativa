# Configuración DNS y CDN — Intranet Educativa

## Dominio

- Dominio raíz: `sistemainstitucioneducativa.stream`
- Subdominio intranet: `intranet.sistemainstitucioneducativa.stream`
- Gestión DNS: Cloudflare

## Registro DNS requerido

| Tipo  | Nombre   | Valor                | Proxy           | TTL  |
| ----- | -------- | -------------------- | --------------- | ---- |
| CNAME | intranet | cname.vercel-dns.com | DNS Only (gris) | Auto |

**Notas**:

- El valor `cname.vercel-dns.com` es el CNAME estándar de Vercel para dominios personalizados
- Cloudflare opera en modo DNS Only: proporciona resolución DNS y gestión del dominio,
  pero no actúa como proxy ni CDN para este subdominio
- La CDN, terminación TLS y caché de borde son responsabilidad exclusiva de Vercel Edge Network
- NO crear registro A; Vercel requiere CNAME para dominios personalizados
- NO modificar registros existentes de SportLive u otros subdominios

## Responsabilidades por servicio

| Servicio   | Responsabilidad                                                                              |
| ---------- | -------------------------------------------------------------------------------------------- |
| Cloudflare | Resolución DNS, gestión del dominio                                                          |
| Vercel     | CDN (Edge Network), terminación TLS (Let's Encrypt), caché de borde, protección contra abuso |

## Configuración de Cloudflare

### SSL/TLS

- Modo: no aplica directamente (con DNS Only, Cloudflare no intercepta TLS)
- Certificado HTTPS: gestionado por Vercel (Let's Encrypt, auto-renovación)
- El certificado actual es válido hasta 2027-03-15

### DNS

- Cloudflare provee resolución DNS rápida con su red Anycast
- El registro CNAME apunta a la infraestructura de Vercel
- No se requieren Page Rules, Cache Rules ni WAF en Cloudflare

## Configuración de Vercel

### Dominio personalizado

```
Vercel Dashboard → Project Settings → Domains
  → Add: intranet.sistemainstitucioneducativa.stream
  → Type: CNAME pointing to cname.vercel-dns.com
```

Vercel emite automáticamente un certificado Let's Encrypt para el dominio.

### Servicios de Vercel activos

| Aspecto            | Configuración                                          |
| ------------------ | ------------------------------------------------------ |
| TLS                | Let's Encrypt, auto-renovación, TLS 1.2+               |
| CDN                | Vercel Edge Network (~300 PoPs globales)               |
| Caché de estáticos | `/_next/static/*` con `immutable`, favicon con `s-w-r` |
| HTTP/2             | Habilitado                                             |
| Protección         | Protección básica contra abuso (plan Hobby)            |

## Verificación

```bash
# Resolución DNS (debe resolver a IPs de Vercel, no de Cloudflare)
nslookup intranet.sistemainstitucioneducativa.stream
# → CNAME: 433007dc...vercel-dns-017.com
# → IPs: 64.29.17.1, 216.198.79.1

# Certificado HTTPS
curl -vI https://intranet.sistemainstitucioneducativa.stream 2>&1 | grep "subject:"
# → CN=intranet.sistemainstitucioneducativa.stream (Let's Encrypt)

# Headers de Vercel (no deben aparecer headers cf-)
curl -sI https://intranet.sistemainstitucioneducativa.stream/login | grep -iE "server:|x-vercel"
# → Server: Vercel
# → X-Vercel-Cache: HIT
```

## Precauciones

- No activar proxy de Cloudflare (nube naranja) sin evaluar compatibilidad con Vercel
- No configurar redirect rules en Cloudflare que interfieran con Vercel
- No activar Cloudflare Workers ni Pages para este subdominio
- No modificar registros de subdominios existentes
