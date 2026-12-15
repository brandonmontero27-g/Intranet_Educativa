# Costos y límites del plan gratuito — Intranet Educativa

## Resumen de costos

**Costo total mensual: $0 USD** (dentro de los límites del plan gratuito)

## Desglose por servicio

### Vercel — Plan Hobby (gratis)

| Recurso                       | Límite                | Uso estimado |
| ----------------------------- | --------------------- | ------------ |
| Bandwidth                     | 100 GB/mes            | < 5 GB       |
| Serverless Function Execution | 100 hrs/mes           | < 5 hrs      |
| Edge Function Execution       | 500K invocaciones/mes | < 50K        |
| Build Minutes                 | 6000 min/mes          | < 100 min    |
| Deployments                   | Sin límite            | ~20/mes      |
| Concurrent Builds             | 1                     | Suficiente   |
| Team Members                  | 1 (personal)          | 1            |

**Restricciones relevantes**:

- No protección de password en preview deployments (requiere Pro $20/mes)
- No analytics de servidor
- No ISR en Edge

### Supabase — Free Tier

| Recurso        | Límite                        | Uso estimado           |
| -------------- | ----------------------------- | ---------------------- |
| Storage        | 500 MB                        | < 100 MB               |
| Projects       | 2                             | 1                      |
| Compute        | Nano (shared CPU, 0.5 GB RAM) | Suficiente             |
| Edge Functions | 500K invocaciones/mes         | No usado               |
| Realtime       | 200 conexiones concurrentes   | No usado               |
| Auth           | 50K MAU                       | No usado (auth propia) |
| Auto-pause     | 7 días inactividad            | Activo                 |
| Backups        | 7 días                        | Incluido               |

**Restricciones relevantes**:

- Pausa automática tras 7 días sin actividad (cold start ~2-5s al reactivar)
- Sin read replicas en free
- Data API desactivada (no requerida)
- Supabase Auth no utilizado (autenticación propia con Argon2id)

### Cloudflare — Plan Free

| Recurso          | Límite     | Uso estimado |
| ---------------- | ---------- | ------------ |
| DNS Queries      | Ilimitadas | —            |
| CDN Bandwidth    | Ilimitado  | < 5 GB       |
| SSL Certificates | Ilimitados | 1            |
| DDoS Protection  | Incluida   | —            |
| Page Rules       | 3          | 0            |
| WAF Rules        | 5          | 0-1          |

**Restricciones relevantes**:

- Sin WAF avanzado
- Sin analytics de caché detallado

### Resend — Plan Free

| Recurso    | Límite       | Uso estimado |
| ---------- | ------------ | ------------ |
| Emails/día | 100          | < 20         |
| Emails/mes | 3,000        | < 500        |
| Dominios   | 1            | 1            |
| API Keys   | 2            | 1            |
| Webhooks   | No incluidos | —            |

**Restricciones relevantes**:

- Sin dominio personalizado de envío en free
- Sin webhooks de delivery status
- Sin reintentos automáticos (implementados en la aplicación)

### GitHub Actions — Plan Free

| Recurso               | Límite  | Uso estimado |
| --------------------- | ------- | ------------ |
| Minutos/mes (Linux)   | 2,000   | < 200        |
| Storage de artifacts  | 500 MB  | < 50 MB      |
| Concurrent Jobs       | 20      | 4            |
| Retention (artifacts) | 90 días | —            |

**Restricciones relevantes**:

- Sin runners self-hosted en free
- Sin environments protegidos (requiere Pro para repos privados)

## Escenarios de upgrade

| Escenario                      | Servicio afectado | Plan requerido | Costo          |
| ------------------------------ | ----------------- | -------------- | -------------- |
| > 500 MB storage o sin pausa   | Supabase          | Pro            | $25/mes        |
| Preview protegido con password | Vercel            | Pro            | $20/mes        |
| Dominio de email personalizado | Resend            | Pro            | $20/mes        |
| WAF avanzado                   | Cloudflare        | Pro            | $20/mes        |
| CI/CD > 2000 min               | GitHub            | Team           | $4/usuario/mes |

## Notas

- Todos los costos verificados a diciembre 2026
- Los límites pueden cambiar; consultar documentación oficial
- El plan gratuito es adecuado para demostración académica y operación
  de una institución educativa con < 500 usuarios activos
- No se han contratado ni activado servicios de pago
