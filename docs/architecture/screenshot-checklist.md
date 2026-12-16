# Checklist de capturas esenciales — Intranet Educativa

Capturas priorizadas para evidencia del trabajo final. Total: 18 capturas.

## Infraestructura y despliegue (5 capturas)

- [ ] **CAP-01**: Cloudflare DNS — registro CNAME con estado DNS Only (nube gris)
- [ ] **CAP-02**: Vercel Dashboard — proyecto intranet-educativa con último deploy exitoso
- [ ] **CAP-03**: Supabase Dashboard — proyecto activo con tablas visibles
- [ ] **CAP-04**: GitHub Actions — CI run #23 con 6/6 jobs green
- [ ] **CAP-05**: Navegador HTTPS — candado verde en intranet.sistemainstitucioneducativa.stream

## Funcionalidad del sistema (7 capturas)

- [ ] **CAP-06**: Pantalla de login con formulario de autenticación
- [ ] **CAP-07**: Dashboard principal después de autenticación exitosa
- [ ] **CAP-08**: Gestión de estudiantes — lista paginada con datos visibles
- [ ] **CAP-09**: Gestión de docentes — lista con asignaciones
- [ ] **CAP-10**: Gestión de roles y permisos — tabla de permisos asignados
- [ ] **CAP-11**: Registro de auditoría — log con operaciones registradas
- [ ] **CAP-12**: Gestión de periodos académicos — periodo activo visible

## Pruebas y rendimiento (4 capturas)

- [ ] **CAP-13**: Terminal — resultado de `vitest` con 426 unit + 247 integration tests passing
- [ ] **CAP-14**: Terminal — resultado de Playwright con 63 E2E tests passing
- [ ] **CAP-15**: Terminal — resultado de k6 Fase 3a (10 VUs, thresholds passing)
- [ ] **CAP-16**: Terminal — resultado de k6 Fase 3b (50 VUs, threshold cruzado visible)

## Código y arquitectura (2 capturas)

- [ ] **CAP-17**: VS Code / editor — estructura de directorios src/ con módulos visibles
- [ ] **CAP-18**: Prisma schema — vista parcial con modelos principales (Person, UserAccount, Institution)

---

## Notas

- Cada captura debe mostrar fecha/hora visible (reloj del sistema o timestamp del servicio).
- Para capturas de terminal, incluir el comando ejecutado y el resultado completo.
- No incluir credenciales, tokens ni datos personales reales en las capturas.
- Las capturas CAP-01 a CAP-05 corresponden a evidencia de infraestructura ya
  confirmada en la auditoría (CI #23 green, DNS Only, Vercel deploy operativo).
