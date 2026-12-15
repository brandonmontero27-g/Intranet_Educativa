# Configuración DNS y CDN — Intranet Educativa

## Dominio

- Dominio raíz: `sistemainstitucioneducativa.stream`
- Subdominio intranet: `intranet.sistemainstitucioneducativa.stream`
- Gestión DNS: Cloudflare

## Registro DNS requerido

| Tipo  | Nombre   | Valor                | Proxy             | TTL  |
| ----- | -------- | -------------------- | ----------------- | ---- |
| CNAME | intranet | cname.vercel-dns.com | Proxied (naranja) | Auto |

**Notas**:

- El valor `cname.vercel-dns.com` es el CNAME estándar de Vercel para dominios personalizados
- El proxy de Cloudflare (nube naranja) habilita CDN y protección DDoS
- NO crear registro A; Vercel requiere CNAME para dominios personalizados
- NO modificar registros existentes de SportLive u otros subdominios

## Configuración de Cloudflare

### SSL/TLS

- Modo: **Full (strict)**
- Certificado de origen: no requerido (Vercel provee certificado)
- Always Use HTTPS: activado
- Minimum TLS Version: 1.2

### Caché

- No se requieren Page Rules adicionales
- El `Cache-Control` de la aplicación controla el comportamiento
- Estáticos (`/_next/static/*`): cacheados automáticamente por Cloudflare
- Dinámicos: no cacheados (no-store)

### Seguridad

- Bot Fight Mode: considerar activar
- Challenge Passage: 30 minutos
- Browser Integrity Check: activado

## Configuración de Vercel

### Dominio personalizado

```
Vercel Dashboard → Project Settings → Domains
  → Add: intranet.sistemainstitucioneducativa.stream
  → Type: CNAME pointing to cname.vercel-dns.com
```

Vercel emite automáticamente un certificado Let's Encrypt para el dominio.

### Compatibilidad Cloudflare + Vercel

| Aspecto    | Configuración                                      |
| ---------- | -------------------------------------------------- |
| SSL        | Full (strict) en Cloudflare — evita redirect loops |
| Proxy      | Compatible — Cloudflare como reverse proxy         |
| Cache      | Cloudflare respeta Cache-Control del origin        |
| Websockets | No requeridos en esta aplicación                   |
| HTTP/2     | Habilitado en ambos                                |

## Verificación

```bash
# Resolución DNS
dig intranet.sistemainstitucioneducativa.stream +short
# → Debe resolver a IPs de Cloudflare

# Certificado HTTPS
curl -vI https://intranet.sistemainstitucioneducativa.stream 2>&1 | grep "subject:"
# → CN=intranet.sistemainstitucioneducativa.stream

# Headers de Cloudflare
curl -I https://intranet.sistemainstitucioneducativa.stream 2>&1 | grep -i "cf-"
# → cf-ray, cf-cache-status headers presentes
```

## Precauciones

- No usar DNS-only (nube gris) si se desea CDN de Cloudflare
- No configurar redirect rules que interfieran con Vercel
- No activar Cloudflare Workers ni Pages para este subdominio
- No modificar registros de subdominios existentes
