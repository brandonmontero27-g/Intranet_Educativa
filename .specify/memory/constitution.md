<!--
╔══════════════════════════════════════════════════════════════════╗
║                     SYNC IMPACT REPORT                         ║
║  Constitution: Intranet Educativa                              ║
║  Version Change: 1.0.0 → 1.0.1 (patch — clarifications)       ║
║  Date: 2026-11-27                                              ║
╠══════════════════════════════════════════════════════════════════╣
║  BUMP RATIONALE: PATCH — Clarifications and refinements that   ║
║  do not alter fundamental rules or add new principles.         ║
╠══════════════════════════════════════════════════════════════════╣
║  MODIFIED SECTIONS:                                            ║
║    - Principio I: criterio de verificación corregido para      ║
║      eliminar requisito de despliegue independiente por módulo  ║
║    - Principio IV: aclaración sobre verificación de normativa  ║
║      peruana vigente durante implementación                    ║
║    - Principio V: registro de auditoría académica ampliado     ║
║      para incluir motivo de modificación                       ║
║    - Seguridad, Roles y Auditoría: resolución de permisos      ║
║      reformulada para considerar contexto y evitar escalación  ║
║      de privilegios; perfiles declarados como clasificación    ║
║      inicial; motivo de modificación añadido a log de          ║
║      auditoría de operaciones sensibles                        ║
║  ADDED SECTIONS: None                                          ║
║  REMOVED SECTIONS: None                                        ║
║  DEFERRED TODOs: None                                          ║
╚══════════════════════════════════════════════════════════════════╝
-->

# Intranet Educativa Constitution

## Visión del Proyecto

Desarrollar una plataforma web integral para una institución educativa
que comprende los niveles inicial, primaria y secundaria. La plataforma
centraliza los procesos administrativos, académicos, de seguimiento
estudiantil y comunicación institucional.

El sistema DEBE gestionar los siguientes dominios funcionales:

- Estudiantes y expedientes académicos
- Padres y apoderados
- Docentes y personal administrativo
- Matrículas
- Grados, secciones y aulas
- Asistencia y puntualidad
- Calificaciones y evaluaciones
- Seguimiento del rendimiento académico
- Observaciones e incidencias
- Tutoría y seguimiento estudiantil
- Portal privado para padres de familia
- Comunicados y reuniones
- Notificaciones institucionales
- Reportes y estadísticas
- Indicadores de gestión educativa

La plataforma operará inicialmente para una única institución educativa.
Su arquitectura DEBE permitir una futura expansión a múltiples
instituciones independientes sin reescritura estructural.

Prioridades del proyecto: seguridad, mantenibilidad, escalabilidad,
usabilidad, integridad de datos y calidad del software.

## Principios Fundamentales

### I. Arquitectura Modular y Separación de Responsabilidades

- El sistema DEBE organizarse mediante módulos funcionales independientes
  con alta cohesión y bajo acoplamiento.
- Cada módulo DEBE tener límites claros de responsabilidad dentro de su
  dominio. Un módulo NO DEBE asumir responsabilidades de otro dominio.
- La reutilización de componentes y servicios compartidos es PERMITIDA
  cuando reduce duplicación sin introducir acoplamiento artificial.
- Se DEBEN aplicar principios de arquitectura limpia cuando aporten valor
  medible en mantenibilidad o testabilidad.
- NO SE DEBE implementar una arquitectura de microservicios prematura. Se
  DEBE priorizar una arquitectura monolítica modular que permita
  evolucionar el sistema de forma controlada.
- Criterio de verificación: cada módulo DEBE poder desarrollarse y
  probarse de forma aislada dentro de los límites del monolito. El
  despliegue independiente por módulo NO es un requisito en una
  arquitectura monolítica modular.

### II. Calidad y Mantenibilidad del Código

- Se DEBEN aplicar principios SOLID cuando sean pertinentes al contexto.
- El código DEBE ser legible, organizado y autoexplicativo. La
  documentación inline se reserva para explicar el "por qué", no el "qué".
- NO SE DEBE duplicar lógica de negocio. Toda duplicación DEBE
  justificarse técnicamente o eliminarse mediante abstracción.
- Se DEBEN aplicar KISS (Keep It Simple, Stupid) y YAGNI (You Aren't
  Gonna Need It) como filtros de decisión de diseño.
- El proyecto DEBE establecer convenciones consistentes de nomenclatura
  para archivos, funciones, clases, variables y componentes. Las
  convenciones se definirán durante la fase PLAN conforme a las
  tecnologías seleccionadas.
- Se DEBE mantener tipado seguro (type safety) cuando la tecnología lo
  permita. Se PROHIBEN tipos `any` o equivalentes excepto en fronteras
  de integración con servicios externos debidamente documentados.
- NO SE DEBEN introducir soluciones improvisadas (workarounds) que
  comprometan la mantenibilidad. Toda solución temporal DEBE documentarse
  como deuda técnica con un plan de resolución.
- Criterio de verificación: todo módulo, componente o servicio DEBE tener
  una única responsabilidad bien definida y documentada.

### III. Seguridad desde el Diseño

- Se DEBEN aplicar los principios de seguridad de OWASP Top 10 durante
  todas las etapas del desarrollo.
- El sistema DEBE implementar autenticación segura con mecanismos
  resistentes a ataques de fuerza bruta, credential stuffing y session
  hijacking.
- La autorización DEBE aplicar el principio de mínimo privilegio: cada
  usuario accede exclusivamente a los recursos y operaciones que su rol
  autoriza.
- Todos los datos de entrada DEBEN validarse y sanitizarse tanto en el
  cliente como en el servidor. La validación del servidor es obligatoria;
  la del cliente es complementaria.
- Las sesiones, credenciales y secretos DEBEN protegerse mediante
  mecanismos criptográficos apropiados. Los secretos NO DEBEN almacenarse
  en código fuente ni en repositorios de control de versiones.
- El sistema DEBE prevenir vulnerabilidades de inyección SQL, XSS, CSRF,
  IDOR y control de acceso inadecuado.
- Los mensajes de error NO DEBEN exponer información sensible del sistema
  (stack traces, rutas internas, versiones de software, esquemas de base
  de datos).
- Todos los endpoints DEBEN estar protegidos según los permisos del
  usuario autenticado. Los endpoints sin autenticación DEBEN ser
  explícitamente declarados y justificados.
- Criterio de verificación: toda funcionalidad DEBE pasar una revisión de
  seguridad antes de considerarse completa.

### IV. Privacidad y Protección de Menores

- Los datos personales y académicos de estudiantes menores de edad DEBEN
  recibir protección reforzada. Se DEBE considerar la Ley N° 29733 (Ley
  de Protección de Datos Personales del Perú) y sus disposiciones
  aplicables a menores de edad como marco de referencia. Durante la fase
  de implementación, se DEBE verificar la normativa peruana vigente en
  materia de protección de datos personales de menores para confirmar
  su aplicabilidad y cumplimiento actualizado.
- Los controles de acceso DEBEN restringirse según roles y
  responsabilidades. Un padre o apoderado DEBE acceder exclusivamente a
  la información de los estudiantes que tiene debidamente vinculados y
  autorizados en el sistema.
- NO SE DEBE permitir el acceso mediante DNI o código de estudiante como
  único mecanismo de autenticación. Se DEBE requerir autenticación
  completa (credenciales + verificación de vínculo).
- La información personal, familiar, académica y de incidencias DEBE
  estar protegida por controles de acceso granulares.
- Las consultas y modificaciones a datos sensibles (expedientes, notas,
  incidencias) DEBEN registrarse en un log de auditoría.
- Se DEBE aplicar el principio de minimización de datos: cada interfaz
  DEBE mostrar únicamente la información necesaria para la función que
  el usuario está realizando.
- NO SE DEBE exponer información innecesaria en listados, búsquedas o
  reportes. Los filtros y resultados DEBEN respetar el alcance del rol.
- Criterio de verificación: ningún endpoint ni vista DEBE permitir el
  acceso a datos de un estudiante por parte de un usuario sin vínculo
  autorizado verificable.

### V. Integridad y Consistencia de Información

- La base de datos DEBE mantener integridad referencial en todas las
  relaciones entre entidades.
- El sistema DEBE prevenir la duplicidad de registros mediante
  restricciones de unicidad y validaciones de negocio.
- Las matrículas, registros de asistencia y calificaciones DEBEN
  mantener consistencia transaccional. Las operaciones que afectan
  múltiples tablas DEBEN ejecutarse dentro de transacciones.
- Las operaciones concurrentes sobre los mismos registros DEBEN
  controlarse mediante mecanismos de bloqueo optimista o pesimista
  según corresponda.
- Las modificaciones a calificaciones, asistencia y datos académicos
  críticos DEBEN mantener un historial de versiones que registre: el
  valor anterior, el nuevo valor, el motivo de la modificación, el
  usuario responsable, y la fecha y hora de la operación.
- El sistema DEBE diseñar mecanismos de respaldo y recuperación que
  protejan contra pérdida o corrupción de información.
- Criterio de verificación: toda operación de escritura sobre datos
  académicos críticos DEBE ser verificable mediante el historial de
  modificaciones.

### VI. Escalabilidad y Evolución del Sistema

- El diseño inicial DEBE optimizarse para una única institución
  educativa. NO SE DEBE implementar multitenancy en la primera versión.
- La arquitectura DEBE preparar el camino para incorporar múltiples
  instituciones en el futuro mediante un diseño que permita aislar datos
  por institución (tenant ID, esquemas separados o estrategia equivalente)
  sin reescritura estructural.
- Cuando se habilite la capacidad multiinstitucional, el aislamiento de
  información entre instituciones DEBE ser absoluto. Ninguna institución
  DEBE poder acceder a datos de otra.
- Los módulos DEBEN diseñarse para poder ampliarse sin reescribir los
  módulos existentes (principio Open/Closed).
- El sistema DEBE considerar el crecimiento en usuarios concurrentes,
  volumen de registros académicos y operaciones simultáneas.
- NO SE DEBE introducir complejidad prematura en nombre de la
  escalabilidad. Toda decisión arquitectónica orientada a escalabilidad
  DEBE justificarse con un escenario de crecimiento concreto.
- Criterio de verificación: la adición de un nuevo módulo funcional NO
  DEBE requerir modificaciones en módulos existentes que no estén
  directamente relacionados.

### VII. Experiencia de Usuario y Accesibilidad

- Las interfaces DEBEN ser intuitivas y consistentes en diseño visual,
  interacción y terminología.
- La experiencia DEBE adaptarse según el tipo de usuario:
  administradores y directivos requieren vistas analíticas; docentes
  requieren flujos operativos eficientes; padres requieren información
  clara y accesible; estudiantes requieren interfaces apropiadas a su
  nivel educativo.
- El diseño DEBE ser responsive y funcionar correctamente en dispositivos
  de escritorio, tablets y móviles.
- Se DEBEN considerar los principios de accesibilidad web (WCAG 2.1
  nivel AA como referencia).
- La navegación DEBE ser clara, con jerarquía visual coherente y rutas
  predecibles.
- Las interfaces NO DEBEN estar sobrecargadas de información. Se DEBE
  aplicar revelación progresiva cuando corresponda.
- Los mensajes de error DEBEN ser comprensibles para el usuario final
  (sin jerga técnica) e indicar la acción correctiva cuando sea posible.
- Los mensajes de confirmación DEBEN ser explícitos sobre la acción
  realizada y sus consecuencias.
- Criterio de verificación: cada flujo de usuario DEBE completarse en un
  número razonable de pasos y sin ambigüedad en las acciones disponibles.

### VIII. Pruebas y Aseguramiento de Calidad

- Toda funcionalidad DEBE contar con pruebas unitarias que verifiquen la
  lógica de negocio de forma aislada.
- Los módulos que interactúan entre sí DEBEN contar con pruebas de
  integración que verifiquen la comunicación y el flujo de datos.
- Los procesos críticos (matrícula, registro de calificaciones,
  autenticación, gestión de permisos) DEBEN contar con pruebas
  end-to-end.
- Las pruebas DEBEN verificar que la autenticación y autorización
  funcionan correctamente, incluyendo accesos denegados y escalación
  de privilegios.
- Se DEBE probar el aislamiento de información: un usuario NO DEBE
  acceder a datos fuera de su alcance autorizado.
- Las operaciones concurrentes sobre datos compartidos DEBEN probarse
  para verificar consistencia.
- Se DEBEN probar escenarios excepcionales: datos inválidos, conexiones
  perdidas, timeouts, estados inconsistentes.
- La integridad referencial DEBE verificarse mediante pruebas que
  confirmen que las restricciones de base de datos funcionan
  correctamente.
- Una funcionalidad NO SE DEBE considerar terminada sin pruebas
  apropiadas según su nivel de criticidad.
- Los defectos descubiertos DEBEN documentarse y los resultados de
  pruebas DEBEN ser trazables.
- Criterio de verificación: toda funcionalidad entregada DEBE incluir
  evidencia de pruebas ejecutadas y aprobadas.

### IX. Desarrollo Basado en Especificaciones

- El proyecto DEBE utilizar GitHub Spec Kit como metodología principal
  de desarrollo.
- Se DEBE respetar el flujo: Constitution → Specify → Clarify → Plan →
  Tasks → Analyze → Implement.
- NO SE DEBE implementar ninguna funcionalidad sin especificaciones
  aprobadas.
- Los requerimientos, planes y tareas DEBEN mantenerse sincronizados.
  Toda modificación a un requerimiento aprobado DEBE propagarse a los
  planes y tareas derivados.
- Las decisiones arquitectónicas y tecnológicas relevantes DEBEN
  documentarse mediante Architecture Decision Records (ADR).
- Antes de iniciar una implementación, se DEBE verificar la consistencia
  entre la especificación, el plan y las tareas.
- Las decisiones importantes que no estén cubiertas por las
  especificaciones aprobadas DEBEN escalarse para aprobación antes
  de implementarse.
- NO SE DEBEN modificar arbitrariamente los requerimientos aprobados.
  Toda modificación DEBE seguir el proceso de enmienda documentado.
- Se DEBE mantener trazabilidad entre historias de usuario, tareas,
  código fuente y pruebas.
- Criterio de verificación: toda tarea implementada DEBE poder
  rastrearse hasta su especificación de origen.

## Política de Selección Tecnológica

La constitución NO impone un stack tecnológico completo. Las decisiones
tecnológicas se tomarán durante la fase PLAN con base en los
requerimientos funcionales especificados.

### Lineamientos de Selección

- Se DEBEN priorizar tecnologías estables, con documentación oficial
  activa y comunidades de soporte a largo plazo.
- Se DEBE evaluar la compatibilidad entre herramientas del stack antes
  de comprometerse con una selección.
- Se DEBEN evitar dependencias innecesarias y tecnologías redundantes.
- Toda decisión tecnológica DEBE justificarse mediante criterios
  técnicos documentados: rendimiento, seguridad, escalabilidad,
  mantenibilidad y costo.
- Se DEBEN considerar los costos de infraestructura, licenciamiento y
  mantenimiento operativo.
- Se DEBE evaluar la curva de aprendizaje y la facilidad de
  mantenimiento a largo plazo.
- NO SE DEBE introducir sobreingeniería ni complejidad prematura.
- Se DEBEN considerar las necesidades reales de cada módulo funcional.

### Áreas de Decisión Tecnológica (diferidas a PLAN)

Las siguientes áreas requieren evaluación y justificación técnica
documentada mediante ADR durante la fase PLAN:

1. Framework frontend
2. Framework backend
3. Motor de base de datos
4. ORM o capa de acceso a datos
5. Sistema de autenticación y autorización
6. Gestión de archivos y almacenamiento
7. Sistema de notificaciones
8. Servicio de correo electrónico
9. Integración con WhatsApp
10. Infraestructura y hosting
11. Pipeline de despliegue (CI/CD)
12. Frameworks de pruebas automatizadas

NO SE DEBEN instalar dependencias ni generar configuraciones
tecnológicas durante la fase de constitución.

## Estándares Generales de Desarrollo

Las siguientes convenciones DEBEN establecerse durante la fase PLAN,
alineadas con las tecnologías seleccionadas:

### Organización y Nomenclatura

- Estructura de directorios y archivos por dominio funcional.
- Convenciones de nomenclatura para componentes, funciones, clases y
  variables (camelCase, PascalCase, kebab-case según contexto).
- Separación estricta entre lógica de negocio, capa de datos y
  presentación.

### Gestión de Errores y Validación

- Estrategia consistente de gestión de errores y excepciones con
  mensajes clasificados por severidad.
- Validación de datos en fronteras del sistema (entrada de usuario,
  APIs externas) tanto en cliente como en servidor.

### Persistencia y Configuración

- Patrones de acceso a datos y gestión de conexiones.
- Variables de entorno para configuración específica del ambiente.
- Protección de secretos: NO SE DEBEN almacenar en código fuente.
  Se DEBE utilizar un gestor de secretos o variables de entorno
  protegidas.

### Gestión de Dependencias y Documentación

- Archivo de lock para dependencias con versiones exactas.
- Documentación técnica mínima: README del proyecto, guía de
  configuración local, guía de despliegue.
- Las revisiones de código DEBEN verificar cumplimiento con los
  principios de esta constitución.

### Control de Versiones

- Git como sistema de control de versiones.
- Estrategia de branching definida durante PLAN.
- Mensajes de commit descriptivos y convencionales.
- NO SE DEBEN hacer commits directos a la rama principal.

## Seguridad, Roles y Auditoría

### Perfiles del Sistema

El sistema DEBE gestionar los siguientes perfiles de usuario:

| Perfil | Alcance |
|--------|---------|
| Superadministrador | Gestión global de la plataforma |
| Director | Gestión institucional completa |
| Administrador institucional | Operaciones administrativas |
| Personal administrativo | Funciones operativas asignadas |
| Docente | Gestión académica de sus cursos |
| Tutor | Seguimiento de estudiantes asignados |
| Padre o apoderado | Consulta de información de hijos vinculados |
| Estudiante | Consulta de información propia |

Un usuario PUEDE asumir más de un rol simultáneamente. El sistema
DEBE resolver permisos considerando el contexto institucional, los
recursos asignados, las relaciones del usuario con los estudiantes
y las restricciones específicas de cada rol. La combinación de roles
NO DEBE generar privilegios no previstos: el sistema DEBE evaluar
permisos efectivos en función del contexto de la operación, no
mediante una unión simple de todos los permisos de todos los roles.

### Lineamientos de Autorización

- La autorización DEBE basarse en un modelo de roles y permisos
  granulares. Los permisos DEBEN ser atómicos y componibles.
- La información DEBE restringirse por estudiante, aula, sección y
  nivel educativo según el rol del usuario.
- La información familiar DEBE estar protegida: solo los apoderados
  vinculados y el personal autorizado DEBEN acceder a ella.
- Las operaciones sensibles (modificación de notas, eliminación de
  registros, cambios de matrícula) DEBEN registrarse en un log de
  auditoría con: usuario responsable, operación, motivo de la
  modificación, valores anteriores, valores nuevos, fecha y hora, y
  dirección IP.
- El historial de modificaciones de calificaciones, asistencia y otros
  registros académicos críticos DEBE ser inmutable y consultable por
  usuarios autorizados.

### Gestión de Sesiones y Acceso

- Las sesiones DEBEN tener duración máxima configurable y expiración
  por inactividad.
- El sistema DEBE proporcionar mecanismos seguros de recuperación de
  cuentas que no comprometan la identidad del titular.
- Los intentos de acceso no autorizado DEBEN registrarse y, cuando se
  detecten patrones de ataque, DEBEN activarse mecanismos de
  protección (rate limiting, bloqueo temporal).

Los perfiles enumerados constituyen una clasificación inicial. La
matriz detallada de permisos, restricciones y responsabilidades por
perfil se definirá durante la fase Specify.

## Calidad del Producto

La calidad del software es un requisito transversal. Se utilizan las
características de calidad de ISO/IEC 25010:2023 como marco de
referencia:

| Característica | Aplicación en el Proyecto |
|----------------|--------------------------|
| Adecuación funcional | Cobertura completa de los dominios funcionales declarados |
| Eficiencia del desempeño | Tiempos de respuesta apropiados bajo carga esperada |
| Compatibilidad | Interoperabilidad con servicios de notificación y correo |
| Capacidad de interacción | Interfaces usables por todos los perfiles de usuario |
| Fiabilidad | Disponibilidad y recuperación ante fallos |
| Seguridad | Cumplimiento de los principios III y IV de esta constitución |
| Mantenibilidad | Modularidad, reusabilidad y analizabilidad del código |
| Flexibilidad | Capacidad de evolución hacia multiinstitucionalidad |

Los criterios de aceptación y métricas concretas DEBEN definirse
durante las fases Specify y Plan con justificación técnica. NO SE
DEBEN establecer porcentajes arbitrarios de cobertura o rendimiento
sin respaldo en los requerimientos funcionales.

## Gestión de Notificaciones e Integraciones

### Canales de Notificación

La plataforma PUEDE utilizar los siguientes canales:

1. **Notificaciones internas**: dentro de la plataforma web.
2. **Correo electrónico**: para comunicaciones formales e informativas.
3. **WhatsApp**: mediante proveedores e integraciones autorizadas,
   para comunicaciones operativas.

### Principios de Integración

- La lógica de negocio NO DEBE acoplarse directamente a un proveedor
  externo. Se DEBE utilizar una capa de abstracción (patrón adaptador
  o equivalente) que permita cambiar de proveedor sin modificar la
  lógica de negocio.
- El sistema DEBE registrar el estado de cada notificación enviada
  (pendiente, enviada, entregada, fallida).
- Los fallos de envío DEBEN gestionarse mediante reintentos
  configurables y alertas al administrador.
- El sistema DEBE prevenir el envío de notificaciones duplicadas
  mediante mecanismos de idempotencia.
- Se DEBEN respetar los permisos de comunicación, la privacidad del
  destinatario y las preferencias de canal configuradas.
- Los mensajes enviados por canales externos (correo, WhatsApp) NO
  DEBEN incluir información académica sensible detallada. Se DEBE
  utilizar un enlace seguro a la plataforma cuando corresponda.

Las tecnologías y proveedores concretos se decidirán durante PLAN.

## Gobernanza

### Autoridad del Documento

Esta constitución es el documento normativo principal del proyecto.
Toda funcionalidad, decisión arquitectónica y proceso de desarrollo
DEBE cumplir con sus principios.

### Excepciones

Las excepciones a los principios de esta constitución DEBEN:

1. Justificarse técnicamente por escrito.
2. Documentar el impacto de la excepción.
3. Aprobarse antes de implementarse.
4. Registrarse como deuda técnica con plan de resolución cuando
   corresponda.

### Gestión de Cambios

- Todo cambio relevante a esta constitución DEBE incluir un Sync
  Impact Report que documente: versión anterior, versión nueva,
  principios modificados, secciones añadidas o eliminadas, y TODOs
  pendientes.
- Se DEBE utilizar control de versiones (Git) para toda la
  documentación del proyecto.
- Las decisiones arquitectónicas DEBEN documentarse mediante
  Architecture Decision Records (ADR) cuando corresponda.

### Versionado Semántico

La constitución aplica versionado semántico:

- **MAJOR**: cambios incompatibles en principios o reglas
  fundamentales (eliminación o redefinición de principios).
- **MINOR**: incorporación de nuevos principios o ampliaciones
  significativas compatibles con el marco existente.
- **PATCH**: correcciones, aclaraciones y refinamientos que no
  alteran las reglas fundamentales.

### Revisión de Cumplimiento

- Toda revisión de código DEBE verificar el cumplimiento con los
  principios de esta constitución.
- Los procesos de aseguramiento de calidad DEBEN incluir la
  verificación de los criterios establecidos en cada principio.

**Version**: 1.0.1 | **Ratified**: 2026-11-27 | **Last Amended**: 2026-11-27
