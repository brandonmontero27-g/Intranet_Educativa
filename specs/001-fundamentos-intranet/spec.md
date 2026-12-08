# Feature Specification: Fundamentos de la Intranet Educativa

**Feature Branch**: `001-fundamentos-intranet`

**Created**: 2026-11-28

**Status**: Draft

**Constitution Reference**: v1.0.1 (aprobada 2026-11-27)

**Input**: Primera especificación funcional de la Intranet Educativa. Define los
fundamentos del sistema: gestión institucional, usuarios y autenticación, roles y
permisos, gestión de estudiantes, docentes y personal, y padres/apoderados.

## User Scenarios & Testing

### User Story 1 — Registro y configuración de la institución educativa (Priority: P1)

El superadministrador accede al sistema por primera vez y registra la
institución educativa. Ingresa la información general (nombre, código
modular, dirección, teléfonos de contacto, correo institucional). Luego
configura los niveles educativos habilitados (inicial, primaria,
secundaria) y para cada nivel define los grados disponibles. Finalmente,
crea las secciones correspondientes a cada grado.

**Prerrequisito**: Antes de registrar la institución, el sistema requiere
la creación de la primera cuenta de superadministrador mediante un
mecanismo seguro de inicialización (FR-AUT-018). Este proceso se ejecuta
una única vez y se deshabilita permanentemente después.

**Why this priority**: Sin la institución configurada, ningún otro módulo
puede operar. Es el prerequisito absoluto de toda la plataforma.

**Independent Test**: Se puede verificar creando una institución completa
con sus niveles, grados y secciones, y confirmando que la estructura
jerárquica es consistente y consultable.

**Acceptance Scenarios**:

1. **Given** el sistema recién instalado sin instituciones, **When** el
   superadministrador completa el formulario de registro institucional con
   datos válidos, **Then** la institución se registra y se muestra en el
   panel de administración.
2. **Given** una institución registrada, **When** el superadministrador
   habilita el nivel "Primaria" y define los grados 1° a 6°, **Then**
   los grados aparecen bajo el nivel Primaria y están disponibles para
   asignar secciones.
3. **Given** un grado configurado, **When** el superadministrador crea
   las secciones "A" y "B", **Then** las secciones quedan asociadas al
   grado y disponibles para asignar estudiantes.
4. **Given** una institución con niveles y grados configurados, **When**
   el superadministrador intenta crear un grado duplicado en el mismo
   nivel, **Then** el sistema rechaza la operación e informa que el
   grado ya existe.

---

### User Story 2 — Inicio de sesión y gestión de acceso (Priority: P1)

Un usuario previamente registrado en el sistema accede a la plataforma
mediante sus credenciales (correo electrónico y contraseña). El sistema
verifica las credenciales, valida el estado de la cuenta y establece una
sesión segura. El usuario puede cerrar sesión en cualquier momento. Si
olvida su contraseña, puede solicitar un proceso de recuperación de
acceso.

**Why this priority**: La autenticación es la puerta de entrada a toda
funcionalidad. Sin ella no se puede operar ningún módulo.

**Independent Test**: Se puede verificar creando un usuario, iniciando
sesión con credenciales correctas e incorrectas, cerrando sesión y
ejecutando el flujo de recuperación de acceso.

**Acceptance Scenarios**:

1. **Given** un usuario activo con credenciales válidas, **When** ingresa
   su correo y contraseña correctos, **Then** el sistema inicia una
   sesión y lo redirige al panel correspondiente a su rol principal.
2. **Given** un usuario con credenciales inválidas, **When** ingresa una
   contraseña incorrecta, **Then** el sistema muestra un mensaje genérico
   de error sin revelar si el correo existe o la contraseña es incorrecta.
3. **Given** un usuario con cuenta desactivada, **When** intenta iniciar
   sesión con credenciales correctas, **Then** el sistema muestra el
   mismo mensaje genérico de error que para credenciales inválidas. El
   motivo específico (cuenta desactivada) se registra en el log interno
   de autenticación pero NO se revela al usuario externo.
4. **Given** un usuario autenticado, **When** solicita cerrar sesión,
   **Then** la sesión se invalida y el usuario es redirigido a la
   pantalla de inicio de sesión.
5. **Given** un usuario que olvidó su contraseña, **When** solicita
   recuperación de acceso proporcionando su correo, **Then** el sistema
   envía instrucciones de restablecimiento al correo registrado sin
   confirmar ni negar la existencia de la cuenta.
6. **Given** un usuario que recibió el enlace de restablecimiento,
   **When** establece una nueva contraseña que cumple las políticas,
   **Then** la contraseña se actualiza y las sesiones previas se
   invalidan.
7. **Given** un usuario que intenta iniciar sesión, **When** falla más
   veces que el límite configurado en un periodo corto, **Then** el
   sistema aplica un bloqueo temporal y registra el evento.

---

### User Story 3 — Creación y administración de cuentas de usuario (Priority: P1)

Un administrador institucional gestiona las identidades y cuentas de
acceso de las personas que forman parte de la institución. El sistema
distingue tres niveles conceptuales: la persona (individuo con datos de
identidad), los perfiles institucionales (Estudiante, Docente, Personal
Administrativo, Padre/Apoderado) y la cuenta de acceso (credenciales
para operar en el sistema). Una misma persona puede tener varios perfiles
simultáneamente (ej. un docente que también es padre de un estudiante),
pero como máximo una cuenta de acceso. Una persona puede tener perfiles
registrados sin disponer de una cuenta (ej. un estudiante de inicial
cuyos datos registra el administrador). Cuando una persona necesita
acceder al sistema, el administrador crea su cuenta y la vincula a la
persona existente, sin duplicar datos de identidad.

**Why this priority**: Las cuentas de usuario son necesarias para que
cada actor pueda operar en el sistema. Es prerrequisito de los flujos
de autenticación y autorización.

**Independent Test**: Se puede verificar creando cuentas con distintos
roles, vinculándolas a perfiles existentes, confirmando la activación,
y probando la desactivación y reactivación.

**Acceptance Scenarios**:

1. **Given** un administrador autenticado, **When** completa el
   formulario de creación de cuenta con datos válidos y al menos un
   rol, **Then** la cuenta se crea en estado pendiente de activación y
   se envían instrucciones al correo del usuario.
2. **Given** un administrador autenticado, **When** crea una cuenta para
   una persona que ya tiene un expediente registrado (ej. un docente),
   **Then** la cuenta se vincula al expediente existente sin duplicar
   los datos personales.
3. **Given** un estudiante con expediente registrado pero sin cuenta de
   acceso, **When** un administrador consulta el expediente, **Then**
   puede acceder a los datos del estudiante. La existencia de un
   expediente NO implica que la persona tenga cuenta de acceso.
4. **Given** un usuario con cuenta pendiente de activación, **When**
   sigue las instrucciones recibidas y establece su contraseña, **Then**
   la cuenta pasa a estado activo.
5. **Given** un administrador autenticado, **When** intenta crear una
   cuenta con un correo ya registrado, **Then** el sistema rechaza la
   operación e informa que el correo ya está en uso.
6. **Given** un administrador autenticado, **When** desactiva la cuenta
   de un usuario, **Then** las sesiones activas del usuario se invalidan
   y el usuario no puede iniciar sesión hasta que se reactive su cuenta.
7. **Given** un administrador autenticado, **When** reactiva una cuenta
   previamente desactivada, **Then** el usuario puede iniciar sesión
   nuevamente con sus credenciales existentes.

---

### User Story 4 — Asignación de roles y autorización contextual (Priority: P2)

Un administrador asigna roles a los usuarios. Un usuario puede tener
varios roles (por ejemplo, un docente que también es tutor y padre de
un estudiante). El sistema resuelve los permisos en función del
contexto de cada operación: el rol activo, la institución, los recursos
asignados y las relaciones con estudiantes. No se permite que la
combinación de roles genere privilegios no previstos. La asignación del
rol Tutor a un grupo de estudiantes es una operación independiente de la
asignación institucional de docentes a secciones (FR-DOC-005); un tutor
no necesita ser docente de la sección que tutora.

**Why this priority**: La autorización contextual es el mecanismo que
protege la información y controla el acceso. Es prerrequisito de
seguridad para todos los flujos funcionales.

**Independent Test**: Se puede verificar asignando múltiples roles a un
usuario y confirmando que solo puede operar dentro del alcance
autorizado de cada contexto.

**Acceptance Scenarios**:

1. **Given** un usuario con rol Docente asignado a 3° "A" de Primaria,
   **When** intenta consultar la lista de estudiantes, **Then** solo ve
   los estudiantes de 3° "A" de Primaria.
2. **Given** un usuario con roles Docente y Padre, **When** accede a la
   información de un estudiante que no está en su sección ni es su hijo
   vinculado, **Then** el sistema deniega el acceso.
3. **Given** un usuario con rol Tutor asignado a un grupo, **When**
   accede al sistema, **Then** puede consultar la información básica de
   los estudiantes de su grupo de tutoría, pero no puede acceder a
   información de estudiantes fuera de su grupo asignado.
4. **Given** un administrador, **When** asigna un rol a un usuario,
   **Then** el sistema registra la operación en el log de auditoría con
   el usuario que realizó el cambio, la fecha y los roles anteriores y
   nuevos.
5. **Given** un usuario con múltiples roles, **When** realiza una
   operación, **Then** el sistema evalúa los permisos considerando el
   contexto específico de la operación y no mediante una unión simple de
   todos los permisos de todos los roles.

---

### User Story 5 — Registro del expediente del estudiante (Priority: P2)

Un administrador o personal autorizado registra el expediente de un
estudiante con su información personal básica. El registro crea el
expediente institucional del estudiante y permite asociarlo a un nivel
educativo, grado y sección para fines organizativos y de acceso. Este
registro NO constituye una matrícula formal; el proceso de matrícula
operativa se definirá en una especificación posterior.

**Why this priority**: El expediente del estudiante es la entidad
central del sistema. Su registro es necesario antes de cualquier proceso
de matrícula, asistencia, calificaciones o seguimiento académico.

**Independent Test**: Se puede verificar registrando expedientes de
estudiantes, asociándolos a grados y secciones, consultando sus
expedientes con distintos roles, y verificando restricciones de acceso.

**Acceptance Scenarios**:

1. **Given** un administrador autenticado, **When** completa el
   formulario de registro del expediente de un estudiante con datos
   válidos, **Then** el expediente se crea y el estudiante queda
   registrado en la institución.
2. **Given** un estudiante con expediente registrado y un periodo
   académico activo, **When** un administrador lo asocia a un grado y
   sección existentes, **Then** el estudiante aparece en el listado
   organizativo de la sección. Esta asociación requiere un periodo
   académico activo (FR-EST-004); la matrícula formal es un proceso
   posterior independiente.
3. **Given** un estudiante asociado a una sección, **When** un docente
   asignado a esa sección consulta la lista, **Then** ve la información
   básica del estudiante.
4. **Given** un estudiante asociado a una sección, **When** un docente
   no asignado a esa sección intenta consultar su expediente, **Then**
   el sistema deniega el acceso.
5. **Given** un administrador, **When** intenta registrar un estudiante
   con un documento de identidad ya registrado en la misma institución,
   **Then** el sistema rechaza la operación e indica que el estudiante
   ya existe.
6. **Given** un estudiante activo, **When** un administrador cambia su
   estado a retirado, **Then** el estudiante deja de aparecer en los
   listados activos pero su expediente histórico se conserva.
7. **Given** un estudiante, **When** un administrador lo reasigna de
   una sección a otra, **Then** el cambio se registra con fecha, motivo
   y secciones involucradas.

---

### User Story 6 — Registro de docentes y personal, asignación institucional (Priority: P2)

Un administrador registra docentes y personal administrativo con su
información profesional básica. Los docentes reciben una asignación
institucional a una o más secciones, que define su contexto de acceso
dentro del sistema. Esta asignación institucional NO equivale a una
asignación académica (asignaturas, carga horaria, horarios), que se
definirá en una especificación posterior. El personal administrativo se
registra con sus funciones institucionales. La función de tutor es un
rol independiente de la función de docente de asignatura.

**Dependencia**: El registro de docentes y personal puede realizarse
sin un periodo académico configurado. Sin embargo, la asignación
institucional de un docente a una sección (que define su contexto de
acceso) requiere un periodo académico activo (US-8, FR-INS-007,
FR-INS-009). Por lo tanto, la asignación a secciones DEBE ejecutarse
después de que exista un periodo académico activo, aunque el registro
del perfil del docente pueda hacerse antes.

**Why this priority**: Los docentes y el personal son los operadores
principales del sistema. Su registro es necesario para definir su
presencia institucional. La asignación a secciones (que depende del
periodo académico) completa su contexto de acceso.

**Independent Test**: Se puede verificar registrando docentes,
asignándolos institucionalmente a secciones, y confirmando que solo
acceden a información de las secciones asignadas.

**Acceptance Scenarios**:

1. **Given** un administrador autenticado, **When** registra un docente
   con datos válidos, **Then** el docente se registra con estado activo.
2. **Given** un docente registrado y un periodo académico activo,
   **When** un administrador lo asigna institucionalmente a 4° "B" de
   Primaria, **Then** el docente aparece como asignado a esa sección y
   puede acceder a información de los estudiantes de dicha sección. La
   asignación institucional requiere un periodo académico activo
   (FR-DOC-005); la asignación de asignaturas y carga horaria se
   gestionará en una especificación posterior.
3. **Given** un administrador, **When** registra personal
   administrativo con datos válidos, **Then** el personal se registra
   con estado activo y las funciones asignadas.
4. **Given** un docente con asignación institucional a una sección,
   **When** el administrador lo reasigna a otra sección, **Then** la
   asignación anterior se cierra (con fecha de finalización y motivo) y
   se crea una nueva asignación. El historial se conserva y los accesos
   se actualizan.
5. **Given** un docente activo que también tiene perfil de padre con
   vínculos autorizados, **When** un administrador cambia el estado del
   perfil docente a inactivo, **Then** los permisos del perfil docente
   quedan restringidos (no puede acceder a información de secciones
   asignadas), pero la cuenta permanece activa y el acceso de padre se
   conserva sin alteración (FR-DOC-007, SC-011).

---

### User Story 7 — Registro de padres y vinculación con estudiantes (Priority: P2)

Un administrador registra el perfil de un padre o apoderado en el
sistema con sus datos de identidad. Si la persona necesita acceder a la
plataforma, el administrador crea además su cuenta de acceso (proceso
descrito en US-3). Luego establece la vinculación entre el padre y uno
o más estudiantes. La vinculación requiere verificación y autorización
por parte del personal institucional. Una vez vinculado y con cuenta
activa, el padre puede acceder exclusivamente a la información de sus
estudiantes autorizados.

**Why this priority**: La vinculación padre-estudiante es el mecanismo
que habilita el portal de padres y garantiza que solo accedan a la
información de sus hijos. Es un requisito de privacidad y protección de
menores.

**Independent Test**: Se puede verificar creando un padre, vinculándolo
a estudiantes con y sin autorización, y confirmando que solo accede a
información de estudiantes autorizados.

**Acceptance Scenarios**:

1. **Given** un administrador autenticado, **When** registra el perfil
   de un padre o apoderado con datos válidos, **Then** el perfil se
   registra en la institución. Si se crea una cuenta de acceso
   asociada, esta queda en estado pendiente de activación.
2. **Given** un padre registrado y un estudiante registrado, **When** un
   administrador crea una solicitud de vinculación entre ambos
   especificando el tipo de relación (padre, madre, apoderado legal),
   **Then** la vinculación queda en estado pendiente de verificación.
3. **Given** una vinculación pendiente, **When** el personal autorizado
   verifica la documentación y aprueba la vinculación, **Then** el
   estado cambia a autorizado y el padre puede consultar la información
   del estudiante.
4. **Given** un padre con un estudiante vinculado y autorizado, **When**
   el padre consulta información de estudiantes, **Then** solo ve la
   información de los estudiantes que tiene vinculados y autorizados.
5. **Given** un padre autenticado, **When** intenta acceder a
   información de un estudiante no vinculado a su cuenta, **Then** el
   sistema deniega el acceso.
6. **Given** un padre con múltiples estudiantes vinculados, **When** uno
   de los vínculos es revocado por un administrador, **Then** el padre
   deja de tener acceso a la información de ese estudiante, pero
   conserva el acceso a los demás estudiantes autorizados.
7. **Given** un usuario autenticado como padre, **When** intenta buscar
   estudiantes por DNI o código, **Then** el sistema no permite la
   búsqueda: el acceso se basa exclusivamente en vínculos autorizados.

---

### User Story 8 — Configuración de periodo académico (Priority: P3)

Un administrador o director configura el periodo académico de la
institución. Define el año escolar, las fechas de inicio y fin, y la
estructura de periodos internos (bimestres, trimestres u otra
estructura). La configuración es flexible y no asume una estructura
predeterminada.

**Why this priority**: El periodo académico es necesario para los
módulos de matrícula, calificaciones y asistencia, pero su configuración
es independiente y puede definirse después de los fundamentos de
usuarios y estructura institucional.

**Independent Test**: Se puede verificar configurando un año escolar con
distintas estructuras de periodos y confirmando que la configuración es
consultable y modificable.

**Acceptance Scenarios**:

1. **Given** una institución configurada, **When** un administrador
   define un año escolar con fechas de inicio y fin, **Then** el periodo
   se registra y queda disponible para su configuración interna.
2. **Given** un año escolar creado, **When** el administrador define
   periodos internos (ej. 4 bimestres con fechas), **Then** los periodos
   se registran y no se solapan entre sí.
3. **Given** un año escolar con periodos definidos, **When** el
   administrador intenta crear un periodo que se solapa con otro
   existente, **Then** el sistema rechaza la operación e indica el
   conflicto.
4. **Given** un año escolar activo, **When** el administrador cambia su
   estado a cerrado, **Then** el sistema marca el periodo como cerrado
   administrativamente, finaliza automáticamente todas las asignaciones y
   asociaciones vigentes de ese periodo (FR-INS-009), y registra la fecha
   del cambio. Este cierre es un cambio de estado administrativo; el
   cierre académico (finalización de calificaciones, actas, etc.) se
   definirá en especificaciones posteriores.

---

### User Story 9 — Consulta del expediente del estudiante por padre autorizado (Priority: P3)

Un padre o apoderado con vínculo autorizado accede al portal de padres
y consulta la información disponible de su hijo o estudiante vinculado.
Puede ver datos básicos del estudiante, sección asignada y nivel
educativo. La información detallada de matrícula, calificaciones y
asistencia estará disponible en especificaciones posteriores.

**Why this priority**: Es el flujo principal del portal de padres y
valida que la vinculación, la autorización contextual y la protección de
datos funcionan correctamente de extremo a extremo.

**Independent Test**: Se puede verificar autenticando a un padre y
confirmando que ve exclusivamente la información de sus estudiantes
vinculados, con el nivel de detalle autorizado.

**Acceptance Scenarios**:

1. **Given** un padre autenticado con un estudiante vinculado y
   autorizado, **When** accede al portal de padres, **Then** ve una
   lista de sus estudiantes vinculados con nombre, grado, sección y
   estado.
2. **Given** un padre autenticado con dos estudiantes vinculados,
   **When** selecciona uno de ellos, **Then** puede consultar la
   información básica de ese estudiante.
3. **Given** un padre autenticado, **When** la información mostrada no
   incluye datos de estudiantes no vinculados ni información familiar de
   otros padres, **Then** el sistema cumple con el principio de
   minimización de datos.

---

### Edge Cases

- ¿Qué ocurre si un usuario con cuenta activa es eliminado de todos sus
  roles? El sistema DEBE rechazar la operación de revocación del último
  rol e informar al administrador que la cuenta no puede quedar sin
  roles activos (FR-ROL-006).
- ¿Qué ocurre si un estudiante está vinculado a dos padres y uno de
  ellos pierde la custodia o el vínculo legal? El administrador DEBE
  poder revocar el vínculo individualmente sin afectar al otro padre.
- ¿Qué ocurre si se intenta crear una sección para un grado que
  pertenece a un nivel deshabilitado? El sistema DEBE rechazar la
  operación.
- ¿Qué ocurre si un docente es reasignado a otra sección a mitad de
  periodo? El sistema DEBE registrar el cambio con fecha y mantener el
  historial de asignaciones.
- ¿Qué ocurre si un administrador intenta desactivar su propia cuenta?
  El sistema DEBE impedir que el último superadministrador desactive su
  propia cuenta.
- ¿Qué ocurre con el enlace de recuperación de contraseña si ya expiró?
  El sistema DEBE informar al usuario que el enlace ha expirado y
  ofrecer la opción de solicitar uno nuevo.
- ¿Qué ocurre si un estudiante cambia de nivel educativo (ej. de
  primaria a secundaria)? El sistema DEBE permitir la reasignación
  conservando el historial del nivel anterior.
- ¿Qué ocurre si dos usuarios intentan modificar la misma asignación
  de sección simultáneamente? El sistema DEBE aplicar control de
  concurrencia para evitar inconsistencias.
- ¿Qué ocurre si se intenta asociar un estudiante a una sección cuando
  no existe un periodo académico activo? El sistema DEBE impedir la
  asociación e informar que se requiere un periodo académico activo.
- ¿Qué ocurre si se desactiva un perfil de docente que tiene una cuenta
  de usuario activa? El sistema DEBE restringir únicamente los permisos
  asociados a ese perfil; la cuenta permanece activa y los demás perfiles
  de la misma persona conservan su acceso (FR-DOC-007). Si la persona no
  tiene otros perfiles activos con roles vigentes, el sistema DEBE
  recomendar la desactivación de la cuenta al administrador sin aplicarla
  automáticamente.
- ¿Qué ocurre si una persona ya registrada como padre necesita
  registrarse también como docente (o viceversa)? El sistema DEBE
  detectar la coincidencia por documento de identidad (FR-AUT-017) y
  vincular el nuevo perfil a la persona existente sin duplicar datos de
  identidad.
- ¿Qué ocurre si un tutor asignado a un grupo es reasignado a otro
  grupo a mitad de periodo? El sistema DEBE cerrar la asignación de
  tutoría anterior (con fecha de finalización y motivo) y crear una
  nueva, conservando el historial (FR-ROL-009).
- ¿Qué ocurre si se intenta asignar un docente a una sección cuando no
  existe un periodo académico activo? El sistema DEBE impedir la
  asignación e informar que se requiere un periodo académico activo
  (FR-DOC-005).
- ¿Qué ocurre con el mecanismo de inicialización del superadministrador
  después de su primer uso? El mecanismo DEBE quedar permanentemente
  deshabilitado; cualquier intento posterior DEBE ser rechazado y
  registrado en auditoría (FR-AUT-018).
- ¿Qué ocurre si se actualiza el documento de identidad de una persona
  y el nuevo tipo+número ya existe en otra persona? El sistema DEBE
  rechazar la operación y notificar el conflicto sin revelar datos de la
  otra persona (FR-AUT-019).
- ¿Qué ocurre si se cierra un periodo académico que tiene asignaciones
  de docentes, tutorías o asociaciones de estudiantes vigentes? El
  sistema DEBE finalizar automáticamente todas las asignaciones y
  asociaciones vigentes de ese periodo, registrando la fecha de cierre
  como fecha de finalización y "cierre de periodo académico" como motivo
  (FR-INS-009).
- ¿Qué ocurre si se intenta asignar un tutor a un grupo que ya tiene
  una asignación de tutoría vigente en el mismo periodo? El sistema DEBE
  rechazar la nueva asignación (FR-ROL-009, PEN-004). Si se desea
  reemplazar al tutor, primero DEBE finalizarse la asignación vigente.
- ¿Qué ocurre si se reactiva un perfil de docente cuya cuenta fue
  desactivada por decisión administrativa o de seguridad? La reactivación
  del perfil restaura los permisos contextuales de ese perfil, pero NO
  DEBE reactivar automáticamente la cuenta; se requiere una acción
  administrativa independiente (FR-DOC-007). Los permisos del perfil
  reactivado solo serán efectivos una vez la cuenta también esté activa.
- ¿Qué ocurre si se intenta eliminar un grado que tiene secciones con
  historial de asociaciones de estudiantes? El sistema DEBE impedir la
  eliminación física y ofrecer la desactivación o archivado en su lugar
  (FR-INS-005).
- ¿Qué ocurre si un estudiante con asociación vigente a una sección
  cambia de estado a retirado, trasladado o egresado? El sistema DEBE
  cerrar automáticamente la asociación vigente, registrando la fecha de
  la transición de estado como fecha de finalización y el cambio de
  estado como motivo (FR-EST-005).

## Requirements

### Functional Requirements — Gestión Institucional

- **FR-INS-001**: El sistema DEBE permitir registrar una institución
  educativa con los siguientes datos mínimos: nombre oficial, código
  modular (si aplica), dirección, teléfonos de contacto, correo
  institucional y logotipo (opcional).
- **FR-INS-002**: El sistema DEBE permitir configurar los niveles
  educativos habilitados para la institución: inicial, primaria y
  secundaria. Cada nivel PUEDE habilitarse o deshabilitarse de forma
  independiente.
- **FR-INS-003**: El sistema DEBE permitir definir los grados para cada
  nivel educativo habilitado. No se DEBE permitir grados duplicados
  dentro del mismo nivel.
- **FR-INS-004**: El sistema DEBE permitir crear secciones dentro de
  cada grado. Las secciones DEBEN identificarse de forma única dentro de
  su grado (ej. "A", "B", "C"). No se DEBE permitir crear secciones en
  grados de niveles deshabilitados.
- **FR-INS-005**: El sistema DEBE mantener una relación jerárquica
  estricta: Institución → Nivel → Grado → Sección. La eliminación de un
  elemento superior DEBE impedir la eliminación si existen elementos
  dependientes con registros asociados (estudiantes, docentes). Cuando
  una estructura jerárquica tenga registros históricos asociados
  (asignaciones, asociaciones o inscripciones pasadas), el sistema NO
  DEBE permitir su eliminación física; en su lugar, DEBE ofrecer la
  desactivación o archivado de dicha estructura, preservando su
  integridad referencial con los registros existentes.
- **FR-INS-006**: El sistema DEBE permitir editar la información
  institucional. Las modificaciones a datos identificatorios (nombre
  oficial, código modular) DEBEN registrarse en el log de auditoría.
- **FR-INS-007**: El sistema DEBE permitir configurar uno o más periodos
  académicos (años escolares) con fecha de inicio y fecha de fin.
- **FR-INS-008**: Dentro de un periodo académico, el sistema DEBE
  permitir definir subperiodos (bimestres, trimestres u otra estructura
  institucional) con nombre, fecha de inicio y fecha de fin. Los
  subperiodos NO DEBEN solaparse entre sí dentro del mismo periodo
  académico. Las fechas de inicio y fin de cada subperiodo DEBEN estar
  comprendidas dentro de las fechas del periodo académico al que
  pertenecen.
- **FR-INS-009**: El sistema DEBE permitir marcar un periodo académico
  como activo, cerrado o planificado. Solo PUEDE existir un periodo
  académico activo a la vez. Al cerrar un periodo académico, el sistema
  DEBE finalizar automáticamente todas las asignaciones y asociaciones
  vigentes vinculadas a ese periodo (FR-DOC-005, FR-ROL-009,
  FR-EST-004), registrando la fecha de cierre del periodo como fecha de
  finalización y "cierre de periodo académico" como motivo.
- **FR-INS-010**: El sistema DEBE asociar toda la institución a un
  identificador único que permita una futura expansión a múltiples
  instituciones sin modificar la estructura fundamental.

### Functional Requirements — Usuarios y Autenticación

- **FR-AUT-001**: El sistema DEBE permitir crear cuentas de usuario
  mediante un proceso iniciado por un administrador autorizado. El
  registro autónomo por parte de usuarios finales NO está habilitado en
  esta versión. La excepción es el proceso de inicialización del primer
  superadministrador (FR-AUT-018).
- **FR-AUT-002**: Cada cuenta de usuario DEBE tener un correo
  electrónico único como identificador principal. El sistema DEBE
  validar el formato del correo electrónico.
- **FR-AUT-003**: El sistema DEBE gestionar los siguientes estados de
  cuenta: pendiente de activación, activo, desactivado. Las transiciones
  de estado DEBEN registrarse con fecha, usuario responsable y motivo.
- **FR-AUT-004**: El sistema DEBE enviar instrucciones de activación al
  correo del usuario al crear la cuenta. La activación DEBE requerir que
  el usuario establezca su contraseña. Si la entrega del correo falla,
  el sistema DEBE reintentar automáticamente un número configurable de
  veces. Si el fallo persiste, el sistema DEBE registrar el estado del
  envío como fallido y permitir al administrador solicitar el reenvío
  manualmente.
- **FR-AUT-005**: El sistema DEBE autenticar usuarios mediante correo
  electrónico y contraseña. Los mensajes de error mostrados al usuario
  en el proceso de autenticación DEBEN ser genéricos e idénticos para
  todos los escenarios de fallo (correo inexistente, contraseña
  incorrecta, cuenta desactivada, cuenta pendiente de activación). El
  motivo específico del rechazo DEBE registrarse únicamente en el log
  interno de autenticación, accesible solo para administradores
  autorizados.
- **FR-AUT-006**: Las contraseñas DEBEN cumplir una política de
  complejidad configurable. La política por defecto DEBE requerir al
  menos 8 caracteres, incluyendo mayúsculas, minúsculas y números.
- **FR-AUT-007**: Las contraseñas DEBEN almacenarse utilizando un
  algoritmo de hash seguro con salt. Las contraseñas en texto plano NO
  DEBEN almacenarse ni transmitirse.
- **FR-AUT-008**: El sistema DEBE establecer sesiones con duración
  máxima configurable y expiración por inactividad configurable.
- **FR-AUT-009**: El sistema DEBE permitir al usuario cerrar sesión de
  forma explícita, invalidando la sesión actual.
- **FR-AUT-010**: El sistema DEBE proporcionar un mecanismo de
  recuperación de contraseña mediante correo electrónico. El enlace de
  restablecimiento DEBE tener un tiempo de expiración configurable y
  ser de un solo uso. Si la entrega del correo de recuperación falla, el
  sistema DEBE reintentar automáticamente un número configurable de
  veces. Si el fallo persiste, el usuario PUEDE solicitar un nuevo
  enlace de recuperación.
- **FR-AUT-011**: Al restablecer la contraseña, el sistema DEBE
  invalidar todas las sesiones activas previas del usuario.
- **FR-AUT-012**: El sistema DEBE aplicar un mecanismo de protección
  contra intentos masivos de inicio de sesión (rate limiting). Después
  de un número configurable de intentos fallidos, el sistema DEBE
  aplicar un bloqueo temporal progresivo.
- **FR-AUT-013**: El sistema DEBE registrar todos los intentos de inicio
  de sesión (exitosos y fallidos) con fecha, hora e identificador de
  origen (IP u otro mecanismo apropiado).
- **FR-AUT-014**: El sistema DEBE impedir que el último
  superadministrador desactive o elimine su propia cuenta.
- **FR-AUT-015**: El sistema DEBE distinguir tres niveles conceptuales
  de representación de un individuo: (a) la persona, que concentra los
  datos de identidad compartidos (nombres, apellidos, tipo y número de
  documento de identidad, fecha de nacimiento); (b) los perfiles
  institucionales (Estudiante, Docente, Personal Administrativo,
  Padre/Apoderado), que representan las funciones de esa persona dentro
  de la institución y registran únicamente los atributos específicos del
  perfil (ej. especialidad para docentes, contacto de emergencia para
  estudiantes); y (c) la cuenta de acceso (credenciales), que habilita
  la operación en el sistema. Una persona PUEDE tener uno o más perfiles
  institucionales simultáneamente. Un perfil PUEDE existir sin cuenta de
  acceso asociada. La cuenta de acceso se vincula a la persona, no a un
  perfil individual. Los datos de identidad de la persona (nombres,
  apellidos, documento) NO DEBEN duplicarse ni almacenarse de forma
  independiente en los perfiles; cada perfil DEBE referenciar los datos
  de la persona a la que pertenece.
- **FR-AUT-016**: Una persona DEBE tener como máximo una cuenta de
  acceso al sistema, independientemente del número de roles o funciones
  que desempeñe. Los múltiples roles se gestionan mediante FR-ROL-002.
- **FR-AUT-017**: La combinación de tipo y número de documento de
  identidad DEBE ser única a nivel de persona dentro de la institución,
  independientemente del número o tipo de perfiles que esa persona
  tenga. Si al registrar un nuevo perfil (Estudiante, Docente, Personal
  Administrativo o Padre/Apoderado) se detecta que ya existe una persona
  con el mismo documento, el sistema DEBE vincular el nuevo perfil a la
  persona existente en lugar de crear un registro de identidad
  duplicado. Esta regla es transversal a FR-EST-003, FR-DOC-003 y
  FR-APO-001.
- **FR-AUT-018**: El sistema DEBE proporcionar un mecanismo seguro de
  inicialización para crear la cuenta del primer superadministrador
  cuando no existen cuentas en el sistema. Este mecanismo DEBE estar
  disponible únicamente cuando no existe ninguna cuenta registrada y
  DEBE deshabilitarse de forma permanente e irreversible una vez creada
  la primera cuenta. La creación del primer superadministrador DEBE
  registrarse en el log de auditoría como operación de inicialización
  del sistema. El mecanismo NO DEBE habilitar un registro público
  abierto ni quedar accesible después de su uso.
- **FR-AUT-019**: La actualización del documento de identidad de una
  persona (ej. transición de partida de nacimiento a DNI) DEBE
  realizarse sobre el registro de Persona existente. El sistema DEBE:
  (a) mantener la identidad de la Persona sin crear un registro
  duplicado; (b) verificar que el nuevo documento (tipo+número) no
  pertenezca a otra Persona registrada en la institución; (c) conservar
  todos los perfiles institucionales, la cuenta de acceso y las
  vinculaciones asociadas sin alteración; (d) registrar en el log de
  auditoría: documento anterior (tipo y número), documento nuevo (tipo y
  número), motivo, usuario responsable y fecha. Si el nuevo documento
  ya pertenece a otra Persona, el sistema DEBE rechazar la operación e
  informar el conflicto.

### Functional Requirements — Roles y Permisos

- **FR-ROL-001**: El sistema DEBE gestionar los siguientes roles de
  autorización como roles de referencia inicial: Superadministrador, Director,
  Administrador institucional, Personal administrativo, Docente, Tutor,
  Padre o apoderado, Estudiante. Estos roles representan funciones de
  autorización y NO deben confundirse con los perfiles institucionales
  definidos en FR-AUT-015 (Estudiante, Docente, Personal Administrativo,
  Padre/Apoderado), que representan la identidad institucional de una
  persona. Esta clasificación es conforme a la Constitución v1.0.1. La matriz
  detallada de permisos por rol se precisará progresivamente conforme
  se especifiquen los módulos funcionales posteriores (matrícula,
  calificaciones, asistencia, etc.).
- **FR-ROL-002**: Un usuario PUEDE tener asignados uno o más roles
  simultáneamente. La asignación y revocación de roles DEBE ser una
  operación exclusiva de administradores autorizados.
- **FR-ROL-003**: El sistema DEBE resolver permisos en función del
  contexto de la operación, considerando: el rol activo, la institución,
  los recursos asignados (secciones, grados), las relaciones del usuario
  con los estudiantes, y las restricciones específicas de cada rol.
- **FR-ROL-004**: La combinación de múltiples roles en un mismo usuario
  NO DEBE generar permisos superiores a los previstos para cada rol
  individual en su contexto respectivo. El sistema DEBE evaluar cada
  operación en el contexto específico del rol que la autoriza.
- **FR-ROL-005**: Toda asignación, modificación o revocación de roles
  DEBE registrarse en el log de auditoría con: usuario que realizó el
  cambio, usuario afectado, roles anteriores, roles nuevos, fecha y
  hora.
- **FR-ROL-006**: El sistema DEBE impedir que un usuario quede sin
  roles asignados mientras su cuenta esté en estado activo. Si se
  intenta revocar el último rol de una cuenta activa, el sistema DEBE
  rechazar la operación e informar al administrador que la cuenta no
  puede quedar sin roles activos. Esta
  regla aplica exclusivamente a cuentas en estado activo; una cuenta en
  estado pendiente de activación (FR-AUT-003) PUEDE existir con roles
  asignados previamente por el administrador sin que el usuario los haya
  ejercido. El registro de una persona y sus perfiles institucionales
  (FR-AUT-015) NO requiere que exista una cuenta de acceso ni roles
  asignados.
- **FR-ROL-007**: Los permisos DEBEN ser granulares y atómicos. Cada
  permiso DEBE representar una operación específica sobre un recurso
  específico (ej. "ver lista de estudiantes de la sección asignada",
  "editar información de contacto de la institución"). Los permisos
  específicos de los módulos excluidos de esta especificación
  (matrícula, calificaciones, asistencia, tutoría, comunicados) DEBEN
  definirse en las especificaciones de cada módulo respectivo.
- **FR-ROL-008**: El sistema DEBE restringir el acceso a la información
  según el alcance del rol: un Docente solo accede a información de las
  secciones que tiene asignadas institucionalmente; un Padre solo accede
  a información de los estudiantes vinculados y autorizados; un Director
  accede a información de toda la institución.
- **FR-ROL-009**: El sistema DEBE permitir asignar a un usuario con rol
  Tutor a un grupo de tutoría. En esta primera versión, el grupo de
  tutoría se corresponde con una sección existente (FR-INS-004); la
  posibilidad de definir grupos personalizados se evaluará en la
  especificación del módulo de tutoría. Un tutor PUEDE tener asignados
  varios grupos simultáneamente en el mismo periodo. La posibilidad de
  que un mismo grupo tenga varios tutores asignados simultáneamente
  requiere definición institucional (ver PEN-004). Cada asignación DEBE
  registrar: el tutor, el grupo (sección), el periodo académico, la
  fecha de inicio, la fecha de finalización (nula mientras esté
  vigente), el estado (vigente/finalizada) y el motivo de finalización
  (cuando corresponda). Mientras PEN-004 no se resuelva, el sistema DEBE
  impedir que un grupo tenga más de una asignación de tutoría vigente en
  el mismo periodo académico, independientemente de la identidad del
  tutor. Asignaciones finalizadas de tutores anteriores en el mismo grupo
  y periodo NO constituyen duplicado y DEBEN conservarse como historial.
  Esta asignación es independiente de la asignación institucional de
  docentes a secciones (FR-DOC-005): un tutor NO necesita ser docente
  de las secciones que tutora. Una reasignación DEBE cerrar la
  asignación anterior (registrar fecha de finalización, motivo y estado
  finalizada) y crear una nueva, conservando el historial. Las funciones
  completas del módulo de tutoría (seguimiento, intervenciones,
  reportes) se definirán en una especificación posterior.
  **Dependencia**: la asignación de tutoría requiere un periodo
  académico activo (FR-INS-007, FR-INS-009).

### Functional Requirements — Gestión de Estudiantes

- **FR-EST-001**: El sistema DEBE permitir registrar el expediente de
  un estudiante. Los datos de identidad de la persona (nombres,
  apellidos, tipo de documento de identidad — DNI, carné de extranjería,
  pasaporte o partida de nacimiento —, número de documento y fecha de
  nacimiento) se gestionan a nivel de la entidad Persona (FR-AUT-015) y
  NO se duplican en el perfil de estudiante. El perfil de estudiante
  DEBE registrar como atributos específicos: género (las categorías
  disponibles DEBEN definirse conforme a las disposiciones
  institucionales vigentes — ver pendiente PEN-001), dirección de
  domicilio (para fines de contacto institucional), y al menos un
  contacto de emergencia (nombre, relación, teléfono). No se DEBEN
  solicitar datos personales que no tengan una finalidad funcional
  definida dentro del sistema.
- **FR-EST-002**: Cada estudiante DEBE tener un identificador único
  generado por el sistema, independiente del documento de identidad.
- **FR-EST-003**: La combinación de tipo y número de documento de
  identidad de un estudiante DEBE ser única dentro de la institución,
  conforme a la regla de unicidad a nivel de persona (FR-AUT-017). Si
  al registrar un expediente de estudiante se detecta que ya existe una
  persona con ese documento (ej. registrada previamente como padre o
  docente), el sistema DEBE vincular el nuevo perfil de estudiante a la
  persona existente en lugar de crear un registro duplicado. El sistema
  DEBE permitir actualizar el tipo y número de documento (ej. transición
  de partida de nacimiento a DNI) conforme a las reglas de FR-AUT-019.
- **FR-EST-004**: El sistema DEBE permitir asociar a cada estudiante
  con un nivel educativo, un grado y una sección para fines
  organizativos y de control de acceso. Un estudiante DEBE estar
  asociado a exactamente una sección activa en un periodo académico
  dado. Cada asociación DEBE registrar: periodo académico, sección,
  fecha de inicio y fecha de finalización (nula mientras esté vigente).
  Las asociaciones anteriores DEBEN conservarse como historial; una
  reasignación NO DEBE sobrescribir la asociación anterior sino cerrarla
  (registrar fecha de finalización y motivo) y crear una nueva. Esta
  asociación es independiente del proceso de matrícula formal, que se
  definirá en una especificación posterior. Al iniciar un nuevo periodo
  académico, las asociaciones del periodo anterior DEBEN conservarse
  intactas como historial; el sistema NO DEBE copiar, transferir ni
  modificar automáticamente las asociaciones de un periodo a otro. La
  asociación de un estudiante a una sección en el nuevo periodo requiere
  una acción explícita (ya sea manual o como parte del proceso de
  matrícula definido en una especificación posterior). **Dependencia**:
  la asociación requiere un periodo académico activo (FR-INS-007,
  FR-INS-009). Si no existe un periodo académico activo, el sistema
  DEBE permitir registrar el expediente del estudiante pero DEBE
  impedir su asociación a una sección hasta que exista un periodo
  activo.
- **FR-EST-005**: El sistema DEBE gestionar los siguientes estados del
  estudiante dentro de la institución: activo, retirado, trasladado,
  egresado. Las transiciones de estado DEBEN registrarse con fecha,
  motivo y usuario responsable. Al cambiar el estado de un estudiante a
  retirado, trasladado o egresado, el sistema DEBE cerrar
  automáticamente cualquier asociación vigente a una sección
  (FR-EST-004), registrando como fecha de finalización la fecha de la
  transición de estado y como motivo el cambio de estado correspondiente
  (ej. "retiro", "traslado", "egreso"). Los estados relacionados con la
  matrícula formal (matriculado, prematriculado, etc.) se definirán en
  la especificación de matrícula operativa.
- **FR-EST-006**: El expediente del estudiante DEBE ser consultable
  por el personal autorizado según su rol y contexto. La consulta DEBE
  aplicar minimización de datos: cada rol ve únicamente la información
  que necesita.
- **FR-EST-007**: El sistema DEBE permitir reasignar a un estudiante
  de una sección a otra dentro del mismo grado o entre grados. La
  reasignación DEBE cerrar la asociación anterior (registrar fecha de
  finalización y motivo del cambio) y crear una nueva asociación con la
  sección destino, el periodo académico vigente y la fecha de inicio.
  El historial de asociaciones anteriores DEBE conservarse íntegramente.
- **FR-EST-008**: El sistema DEBE conservar el historial completo del
  estudiante: asociaciones a secciones (con periodo académico, fechas,
  motivos de cambio), transiciones de estado y modificaciones al
  expediente. Cada asociación histórica queda vinculada al periodo
  académico en que fue creada. Los registros históricos NO DEBEN
  eliminarse, sobrescribirse ni reasignarse a otro periodo.
- **FR-EST-009**: La búsqueda y consulta de estudiantes DEBE respetar
  el contexto del rol del usuario. Un docente solo DEBE poder buscar
  estudiantes dentro de las secciones asignadas. Un padre NO DEBE poder
  buscar estudiantes; solo ve los que tiene vinculados.

### Functional Requirements — Gestión de Docentes y Personal

- **FR-DOC-001**: El sistema DEBE permitir registrar docentes. Los datos
  de identidad de la persona (nombres, apellidos, tipo de documento de
  identidad — DNI, carné de extranjería o pasaporte —, número de
  documento) se gestionan a nivel de la entidad Persona (FR-AUT-015) y
  NO se duplican en el perfil de docente. El perfil de docente DEBE
  registrar como atributos específicos: correo electrónico, teléfono y
  especialidad o área curricular.
- **FR-DOC-002**: El sistema DEBE permitir registrar personal
  administrativo. Los datos de identidad de la persona (nombres,
  apellidos, tipo de documento de identidad — DNI, carné de extranjería
  o pasaporte —, número de documento) se gestionan a nivel de la entidad
  Persona (FR-AUT-015) y NO se duplican en el perfil. El perfil de
  personal administrativo DEBE registrar como atributos específicos:
  correo electrónico, teléfono y función o cargo dentro de la
  institución.
- **FR-DOC-003**: La combinación de tipo y número de documento de
  identidad de docentes y personal DEBE ser única dentro de la
  institución, conforme a la regla de unicidad a nivel de persona
  (FR-AUT-017). Si al registrar un docente o personal se detecta que ya
  existe una persona con ese documento (ej. registrada como padre), el
  sistema DEBE vincular el nuevo perfil a la persona existente en lugar
  de crear un registro duplicado.
- **FR-DOC-004**: El sistema DEBE gestionar los siguientes estados para
  docentes y personal: activo, inactivo, licencia. Las transiciones de
  estado DEBEN registrarse con fecha, motivo y usuario responsable.
- **FR-DOC-005**: El sistema DEBE permitir asignar institucionalmente
  a un docente a una o más secciones. Esta asignación institucional
  define el contexto de acceso del docente (a qué estudiantes y
  secciones puede acceder) y NO equivale a la asignación de asignaturas
  ni carga académica, que se definirá en una especificación posterior.
  Cada asignación DEBE registrar: sección, periodo académico, fecha de
  inicio, fecha de finalización (nula mientras esté vigente), estado
  (vigente/finalizada) y motivo de finalización (cuando corresponda).
  Una reasignación NO DEBE sobrescribir la asignación anterior sino
  cerrarla (registrar fecha de finalización, motivo y estado finalizada)
  y crear una nueva. **Dependencia**: la asignación requiere un periodo
  académico activo (FR-INS-007, FR-INS-009). El sistema DEBE impedir
  asignar un docente a una sección si no existe un periodo académico
  activo.
- **FR-DOC-006**: El sistema DEBE conservar el historial completo de
  asignaciones institucionales de cada docente: secciones, periodos,
  fechas de inicio y finalización, estado y motivo de finalización. Los
  registros históricos NO DEBEN eliminarse ni sobrescribirse; una
  reasignación cierra la asignación anterior y crea una nueva conforme
  a FR-DOC-005. La función de tutor es un rol independiente que se
  asigna a un usuario a través del sistema de roles (FR-ROL-002,
  FR-ROL-009) y NO depende de la asignación institucional como docente
  de sección.
- **FR-DOC-007**: El estado del perfil de docente o personal
  (activo/inactivo/licencia) y el estado de la cuenta de usuario
  (activo/desactivado) son dimensiones independientes. Al cambiar el
  estado de un perfil de docente o personal a **inactivo**, el sistema
  DEBE restringir únicamente los permisos correspondientes a ese perfil.
  La función de autorización contextual (`canPerform`) DEBE evaluar el
  estado del perfil como condición necesaria: los roles vinculados a un
  perfil inactivo no otorgan permisos, aunque la asignación del rol
  permanezca vigente. Los demás perfiles activos de la misma persona
  conservan su acceso sin alteración. Las sesiones existentes permanecen
  válidas; el usuario puede continuar operando bajo sus otros perfiles
  activos. La **desactivación global de la cuenta** de usuario es una
  operación administrativa diferenciada (`deactivateUserAccount`),
  independiente del estado de cualquier perfil. Si ningún perfil activo
  con roles vigentes queda asociado a la persona, el sistema DEBE
  recomendar la desactivación de la cuenta al administrador, pero NO
  DEBE aplicarla automáticamente. Al pasar a estado de **licencia**, el
  sistema DEBE mantener la cuenta activa pero restringir los permisos
  operativos del perfil según las políticas institucionales que se
  definan. **Reactivación**: reactivar un perfil restaura los permisos
  contextuales de ese perfil (los roles no fueron revocados; la
  evaluación contextual deja de excluirlo). Reactivar una cuenta NO
  DEBE restaurar los permisos de perfiles que permanezcan inactivos ni
  asignaciones previamente finalizadas. Si la cuenta fue desactivada
  por razón administrativa o de seguridad mientras un perfil estaba
  inactivo, reactivar el perfil NO DEBE reactivar la cuenta — se
  requiere una acción administrativa independiente.

### Functional Requirements — Padres y Apoderados

- **FR-APO-001**: El sistema DEBE permitir registrar el perfil de
  padres o apoderados. Los datos de identidad de la persona (nombres,
  apellidos, tipo de documento de identidad — DNI, carné de extranjería
  o pasaporte —, número de documento) se gestionan a nivel de la entidad
  Persona (FR-AUT-015) y NO se duplican en el perfil. El perfil de
  padre/apoderado DEBE registrar como atributos específicos: correo
  electrónico y teléfono. El tipo de relación familiar (padre, madre,
  apoderado legal, otro) NO es
  un atributo del perfil sino de cada vinculación con un estudiante
  (FR-APO-004), ya que una persona puede tener distinta relación legal
  con diferentes estudiantes. El registro del perfil es independiente
  de la creación de una cuenta de acceso. La combinación de tipo y
  número de documento DEBE ser única
  conforme a FR-AUT-017; si la persona ya existe en el sistema con otro
  perfil, el nuevo perfil de padre/apoderado DEBE vincularse a la
  persona existente.
- **FR-APO-002**: La vinculación entre un padre/apoderado y un
  estudiante DEBE seguir un proceso de verificación institucional. La
  vinculación NO DEBE activarse automáticamente.
- **FR-APO-003**: El proceso de vinculación DEBE seguir estos estados:
  solicitada → en verificación → autorizada / rechazada. Una vinculación
  autorizada PUEDE pasar a estado revocada mediante FR-APO-008. Los
  estados rechazada y revocada son terminales: una vinculación en estos
  estados NO PUEDE reactivarse, pero PUEDE crearse una nueva solicitud
  de vinculación entre las mismas partes. Solo el personal autorizado
  PUEDE aprobar, rechazar o revocar una vinculación. Toda transición de
  estado DEBE registrarse en auditoría.
- **FR-APO-004**: Cada vinculación DEBE registrar: el padre/apoderado,
  el estudiante, el tipo de relación familiar (padre, madre, apoderado
  legal, otro — específico de cada vinculación, ya que una persona puede
  tener distinta relación con diferentes estudiantes), el estado actual,
  la fecha de solicitud, la fecha de resolución (autorización o
  rechazo), el usuario que resolvió, y el motivo (obligatorio en caso de
  rechazo). En
  caso de revocación posterior: la fecha de revocación, el usuario que
  revocó y el motivo. El historial completo de transiciones de estado de
  cada vinculación DEBE conservarse.
- **FR-APO-005**: Un padre/apoderado PUEDE estar vinculado a uno o más
  estudiantes. Un estudiante PUEDE tener vinculados a uno o más
  padres/apoderados. La vinculación es independiente por cada par
  padre-estudiante.
- **FR-APO-006**: El padre/apoderado DEBE acceder exclusivamente a la
  información de los estudiantes que tiene vinculados con estado
  autorizado. El sistema NO DEBE permitir buscar, consultar ni acceder
  a información de estudiantes no vinculados.
- **FR-APO-007**: El DNI o código del estudiante NO DEBE ser un
  mecanismo suficiente para acceder a la información del estudiante ni
  para establecer una vinculación. Se DEBE requerir el proceso de
  verificación institucional descrito en FR-APO-002.
- **FR-APO-008**: Un administrador autorizado DEBE poder revocar una
  vinculación previamente autorizada. La revocación DEBE registrarse con
  fecha, motivo y usuario responsable, y DEBE restringir inmediatamente
  el acceso del padre a la información del estudiante afectado sin
  afectar otras vinculaciones del mismo padre.
- **FR-APO-009**: La información del padre/apoderado (datos personales,
  relaciones familiares) DEBE estar protegida. Solo el personal
  autorizado y el propio padre DEBEN poder consultar sus datos.

### Functional Requirements — Seguridad y Auditoría

- **FR-SEG-001**: El sistema DEBE mantener un log de auditoría para
  las siguientes operaciones sensibles: inicialización del primer
  superadministrador (FR-AUT-018); creación, modificación y
  desactivación de cuentas de usuario; actualización de documentos de
  identidad de personas (FR-AUT-019); asignación y revocación de roles
  (FR-ROL-005); asignación, reasignación y finalización de docentes a
  secciones (FR-DOC-005); asignación, reasignación y finalización de
  tutorías (FR-ROL-009); cambios de estado de docentes y personal
  (FR-DOC-004); solicitud, aprobación, rechazo y revocación de
  vinculaciones padre-estudiante (FR-APO-003, FR-APO-008); asociación
  y reasignación de estudiantes a secciones (FR-EST-004, FR-EST-007);
  cambios de estado de estudiantes (FR-EST-005); modificación de datos
  identificatorios de la institución (FR-INS-006); y toda otra
  operación marcada como sensible en esta especificación.
- **FR-SEG-002**: Cada registro de auditoría DEBE contener: usuario
  responsable, operación realizada, entidad afectada, valores anteriores,
  valores nuevos, motivo (cuando corresponda), fecha y hora, e
  identificador de origen.
- **FR-SEG-003**: Los registros de auditoría DEBEN ser inmutables. NO
  DEBEN permitirse modificaciones ni eliminaciones de registros de
  auditoría.
- **FR-SEG-004**: El acceso a los registros de auditoría DEBE estar
  restringido a los perfiles autorizados (Superadministrador, Director,
  Administrador institucional con permiso explícito).
- **FR-SEG-005**: El sistema DEBE proteger la información personal de
  menores de edad aplicando minimización de datos en cada interfaz y
  operación, conforme al Principio IV de la Constitución.
- **FR-SEG-006**: El sistema DEBE impedir la exposición de información
  de estudiantes en mensajes de error, URLs, logs de aplicación
  accesibles a usuarios no autorizados, o cualquier canal no protegido.
- **FR-SEG-007**: Las operaciones sobre datos sensibles (información
  personal de menores, datos familiares, expedientes académicos) DEBEN
  ejecutarse sobre conexiones cifradas.
- **FR-SEG-008**: El sistema DEBE implementar protección contra las
  vulnerabilidades OWASP Top 10 pertinentes: inyección, XSS, CSRF,
  IDOR y control de acceso inadecuado.

### Non-Functional Requirements

- **NFR-001**: Las interfaces DEBEN ser responsive y funcionar
  correctamente en dispositivos de escritorio (1024px+), tablets
  (768px+) y móviles (360px+).
- **NFR-002**: Las interfaces DEBEN cumplir criterios de accesibilidad
  web (WCAG 2.1 nivel AA como referencia), incluyendo: contraste
  adecuado, navegación por teclado, etiquetas en formularios y textos
  alternativos en imágenes.
- **NFR-003**: Los mensajes de error DEBEN ser comprensibles para el
  usuario final, sin jerga técnica, e indicar la acción correctiva
  cuando sea posible.
- **NFR-004**: Las acciones destructivas o irreversibles DEBEN solicitar
  confirmación explícita al usuario antes de ejecutarse.
- **NFR-005**: El sistema DEBE soportar la operación concurrente de
  múltiples usuarios sin pérdida de datos ni inconsistencias.
- **NFR-006**: Los tiempos de respuesta para operaciones comunes
  (consulta de listas, carga de formularios, búsquedas) DEBEN ser
  percibidos como inmediatos por el usuario bajo condiciones normales
  de uso. Las métricas concretas de rendimiento (tiempos máximos en
  milisegundos, percentiles de respuesta) DEBEN definirse durante la
  fase PLAN con base en la infraestructura y la carga esperada.
- **NFR-007**: El diseño funcional DEBE considerar la futura expansión
  a múltiples instituciones sin implementar funcionalidades multitenant
  en esta versión.

### Key Entities

- **Institución**: Representa la entidad educativa. Contiene información
  general, configuración de niveles y datos de contacto. Tiene un
  identificador único que habilita futura multiinstitucionalidad.
- **Nivel Educativo**: Clasificación (inicial, primaria, secundaria)
  habilitada dentro de una institución. Agrupa grados.
- **Grado**: División académica dentro de un nivel educativo (ej. 1°, 2°,
  3°). Agrupa secciones.
- **Sección**: Subdivisión de un grado (ej. "A", "B"). Contiene
  estudiantes y tiene docentes asignados.
- **Periodo Académico**: Intervalo temporal que define un año escolar.
  Contiene subperiodos configurables (bimestres, trimestres, etc.).
- **Persona**: Representa a un individuo dentro de la institución.
  Concentra los datos de identidad compartidos: nombres, apellidos, tipo
  y número de documento de identidad, y fecha de nacimiento. Es la
  entidad raíz que agrupa los perfiles institucionales (Estudiante,
  Docente, Personal Administrativo, Padre/Apoderado) y, opcionalmente,
  una cuenta de acceso. Los perfiles institucionales NO almacenan copias
  independientes de estos datos; referencian a su Persona. Una persona
  tiene un único registro de identidad aunque tenga múltiples perfiles.
  La unicidad se determina por la combinación tipo+número de documento
  dentro de la institución (FR-AUT-017).
- **Usuario (Cuenta de Acceso)**: Representa las credenciales de acceso
  al sistema. Tiene correo electrónico, contraseña (hash), estado de
  cuenta, y uno o más roles asignados. Se vincula a una Persona, no a
  un perfil individual: una persona tiene como máximo una cuenta
  independientemente de sus perfiles (FR-AUT-016).
- **Rol**: Perfil de autorización que define un conjunto de permisos
  contextuales. Un usuario puede tener múltiples roles.
- **Permiso**: Unidad atómica de autorización que representa una
  operación específica sobre un recurso específico en un contexto
  determinado.
- **Estudiante**: Perfil institucional que representa a una persona
  inscrita en la institución con un expediente registrado. Hereda los
  datos de identidad de la Persona y registra atributos específicos del
  estudiante (género, dirección, contacto de emergencia). Puede estar
  asociado a una sección para fines de acceso y control. La matrícula
  formal es un proceso independiente definido en una especificación
  posterior. Es la entidad central del sistema.
- **Docente**: Perfil institucional que representa a un profesional
  educativo registrado en la institución. Hereda los datos de identidad
  de la Persona y registra atributos específicos del docente
  (especialidad o área curricular, correo, teléfono). Tiene asignaciones
  institucionales a una o más secciones en un periodo académico (define
  su contexto de acceso). Cada asignación registra fechas de inicio y
  fin, estado y motivo. La asignación académica (asignaturas, carga
  horaria) se define en una especificación posterior.
- **Personal Administrativo**: Perfil institucional de un colaborador no
  docente con funciones operativas en la institución. Su contexto de
  acceso se determina por el rol asignado (FR-ROL-003); la necesidad de
  una asignación a áreas o niveles específicos se evaluará en una
  especificación posterior (ver PEN-005).
- **Padre/Apoderado**: Perfil institucional de una persona vinculada a
  uno o más estudiantes mediante un proceso de verificación
  institucional. Accede a información exclusivamente de estudiantes
  autorizados. El perfil puede existir sin cuenta de acceso.
- **Asignación de Tutoría**: Relación entre un usuario con rol Tutor y
  un grupo de tutoría (sección en v1) dentro de un periodo académico. Es
  independiente de la asignación institucional de docentes a secciones
  (FR-DOC-005). Registra: tutor, grupo (sección), periodo académico,
  fecha de inicio, fecha de finalización (nula mientras vigente), estado
  (vigente/finalizada) y motivo de finalización. No puede existir más de
  una asignación de tutoría vigente para el mismo grupo (sección) y
  periodo académico, independientemente de la identidad del tutor
  (FR-ROL-009, PEN-004). Un tutor PUEDE tener asignaciones vigentes en
  varios grupos simultáneamente. Asignaciones finalizadas de tutores
  anteriores en el mismo grupo y periodo NO constituyen duplicado y DEBEN
  conservarse como historial. Una reasignación requiere finalizar primero
  la asignación vigente (registrar fecha de finalización, motivo y estado
  finalizada) y crear una nueva, conservando el historial completo.
- **Vinculación Padre-Estudiante**: Relación verificada entre un
  padre/apoderado y un estudiante. Cada vinculación registra: el tipo de
  relación familiar (padre, madre, tutor legal, apoderado, otro), el
  estado del ciclo de vida (solicitada → en verificación → autorizada /
  rechazada / revocada, donde rechazada y revocada son terminales), la
  fecha de cada transición de estado, el usuario que aprobó/rechazó/
  revocó, el motivo de rechazo o revocación (obligatorio), y los datos
  de auditoría completos. La revocación de una vinculación autorizada
  DEBE preservar el historial de la relación para trazabilidad.
- **Registro de Auditoría**: Entrada inmutable que documenta una
  operación sensible con todos los datos de trazabilidad.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Un administrador puede configurar una institución completa
  (datos, niveles, grados, secciones y un periodo académico) en menos de
  15 minutos en su primera interacción con el sistema.
- **SC-002**: Un usuario nuevo puede activar su cuenta y establecer su
  contraseña en menos de 3 minutos desde la recepción del correo de
  activación.
- **SC-003**: Un administrador puede registrar el expediente de un
  estudiante y asociarlo a un grado y sección en menos de 5 minutos,
  dado que la institución ya tiene configurada su estructura académica
  (niveles, grados, secciones) y dispone de un periodo académico activo.
- **SC-004**: El 100% de las operaciones sensibles (creación de cuentas,
  asignación de roles, vinculaciones, cambios de estado) quedan
  registradas en el log de auditoría con todos los campos requeridos.
- **SC-005**: Un padre/apoderado con vínculo autorizado puede consultar
  la información básica de su estudiante en menos de 3 clics desde el
  inicio de sesión.
- **SC-006**: El 0% de los intentos de acceso a información de
  estudiantes no vinculados por parte de un padre resultan exitosos.
- **SC-007**: El sistema impide el 100% de los intentos de creación de
  personas duplicadas (misma combinación tipo+número de documento de
  identidad en la misma institución). Cuando ya existe una persona con
  ese documento, el sistema vincula el nuevo perfil a la persona
  existente (FR-AUT-017) sin crear un registro de identidad duplicado;
  la creación legítima de perfiles adicionales sobre la misma persona
  NO se contabiliza como duplicado.
- **SC-008**: Un docente asignado a una sección accede exclusivamente a
  la información de estudiantes de sus secciones asignadas; el acceso a
  estudiantes de otras secciones es denegado en el 100% de los intentos.
- **SC-011**: Cuando se desactiva un perfil de docente de una persona que
  también tiene perfil de padre con vínculos autorizados, el acceso de
  padre permanece funcional en el 100% de los casos; solo los permisos
  del perfil docente quedan restringidos (FR-DOC-007).
- **SC-009**: Las interfaces son funcionales y legibles en dispositivos
  de 360px de ancho y superiores.
- **SC-010**: El sistema soporta la operación simultánea de múltiples
  usuarios concurrentes sin degradación perceptible en las operaciones
  comunes. La cifra concreta de usuarios concurrentes DEBE definirse
  durante la fase PLAN con base en el tamaño de la institución y la
  infraestructura prevista.

## Assumptions

- Los usuarios tienen acceso a un navegador web moderno y conexión a
  internet estable.
- El registro de usuarios es exclusivamente administrativo (no existe
  autoregistro en esta versión).
- Cada institución define su propia estructura de periodos académicos; el
  sistema no impone una estructura específica (bimestral, trimestral,
  etc.).
- Los niveles educativos se limitan a inicial, primaria y secundaria
  conforme al sistema educativo peruano.
- El correo electrónico es el canal principal para activación de cuentas
  y recuperación de contraseñas.
- La documentación para la verificación de vínculos padre-estudiante se
  gestiona de forma presencial o mediante un proceso institucional
  externo al sistema. El sistema registra la decisión (aprobación o
  rechazo) y el responsable.
- La normativa peruana vigente sobre protección de datos personales (Ley
  N° 29733 y disposiciones complementarias para menores) DEBE
  verificarse durante la fase de implementación para confirmar su
  aplicabilidad y cumplimiento actualizado.
- La gestión de horarios y carga académica de docentes no forma parte
  de esta especificación y se abordará en una especificación posterior.
- Los módulos excluidos (matrícula operativa, calificaciones, asistencia,
  tutoría, comunicados, notificaciones, reportes, dashboards) se
  integrarán con los fundamentos definidos aquí en especificaciones
  posteriores.
- Esta especificación NO establece un límite máximo de estudiantes por
  sección. El control de capacidad o aforo por sección se definirá en
  la especificación de matrícula operativa.
- La importación masiva de personas (estudiantes, docentes, padres)
  mediante archivos (CSV, Excel u otro formato) NO forma parte de esta
  especificación. El registro en esta versión es individual. La
  importación masiva de estudiantes se definirá en la especificación de
  matrícula operativa. Para docentes y personal administrativo (volumen
  bajo), el registro individual es suficiente.
- El soporte para múltiples instituciones (multitenancy) no se
  implementa en esta versión, pero el diseño incluye un identificador
  institucional que lo facilita a futuro.

## Pending Clarifications

### PEN-001: Dato de género en el registro de estudiantes

El campo de género en el formulario de registro de estudiantes requiere
dos decisiones institucionales:

1. **Obligatoriedad**: si el dato de género es obligatorio u opcional en
   el formulario de registro. Esta decisión depende de los requisitos
   administrativos y estadísticos de la institución.
2. **Categorías**: las opciones disponibles (masculino/femenino, opciones
   adicionales, o campo libre) DEBEN definirse conforme a las
   disposiciones institucionales o normativas vigentes.

Hasta que se resuelva, el campo DEBE implementarse como opcional con
categorías configurables. La decisión final sobre obligatoriedad y
categorías DEBE confirmarse antes de la entrega.

**Impacto**: FR-EST-001.

### PEN-002: Reglas de validación específicas por tipo de documento

La decisión RC-001 establece que cada tipo de documento DEBE tener
reglas de validación diferenciadas (formato, longitud, caracteres). Las
reglas exactas de validación (ej. longitud del DNI peruano, formato del
carné de extranjería) DEBEN verificarse contra las disposiciones
oficiales vigentes durante la fase de implementación. No se inventan
reglas de validación en esta especificación.

**Impacto**: FR-EST-001, FR-EST-003, FR-DOC-001, FR-DOC-003, FR-APO-001.

### PEN-003: Permisos específicos por rol para módulos futuros

Los permisos atómicos correspondientes a los módulos excluidos de esta
especificación (matrícula, calificaciones, asistencia, tutoría,
comunicados, notificaciones, reportes) DEBEN definirse en las
especificaciones de cada módulo respectivo. Esta especificación establece
el modelo de autorización contextual y los permisos relacionados con
los fundamentos (gestión de usuarios, estudiantes, docentes, padres,
institución y auditoría).

### PEN-004: Múltiples tutores por grupo de tutoría

¿La institución permite asignar más de un tutor simultáneamente al mismo
grupo de tutoría (sección)? La respuesta determina si FR-ROL-009 debe
permitir múltiples asignaciones vigentes en el mismo grupo y periodo o
mantener la restricción de unicidad. Hasta que se resuelva, el sistema
DEBE permitir como máximo una asignación de tutoría vigente por grupo y
periodo académico, independientemente de la identidad del tutor; esta
restricción NO impide que un grupo tenga asignaciones finalizadas de
tutores anteriores en el mismo periodo, ni que un mismo tutor tenga
asignaciones vigentes en varios grupos simultáneamente.

**Impacto**: FR-ROL-009.

### PEN-005: Asignación institucional de personal administrativo

Los requisitos actuales definen la asignación institucional de docentes
a secciones (FR-DOC-005) y de tutores a grupos (FR-ROL-009), pero no
establecen un mecanismo equivalente para el personal administrativo. El
personal administrativo se registra con una función o cargo (FR-DOC-002)
y su acceso se determina por rol (FR-ROL-003, FR-ROL-008), pero no
tiene una asignación a secciones ni un contexto de acceso explícito
equivalente al de docentes. Si la institución requiere restringir el
acceso del personal administrativo a niveles, grados o secciones
específicos, DEBE definirse el mecanismo correspondiente en una
especificación posterior o como parte de la matriz de permisos por rol.

**Impacto**: FR-DOC-002, FR-ROL-003, FR-ROL-008.

## Resolved Clarifications

### RC-001: Tipos de documento de identidad

**Decisión**: El sistema DEBE soportar múltiples tipos de documento de
identidad: DNI, carné de extranjería, pasaporte y partida de nacimiento.

**Reglas**:

- Cada tipo de documento DEBE tener reglas de validación diferenciadas
  (formato, longitud, caracteres permitidos).
- La unicidad de registros se DEBE comprobar mediante la combinación de
  tipo de documento + número de documento dentro de la misma institución.
- El sistema DEBE permitir actualizar el tipo y número de documento de
  una persona cuando corresponda (ej. un menor que obtiene DNI tras haber
  sido registrado con partida de nacimiento). La actualización DEBE
  registrarse en el log de auditoría con los valores anteriores, los
  nuevos, el motivo, el usuario responsable y la fecha.
- No todos los perfiles están obligados a utilizar el mismo tipo de
  documento.
- La partida de nacimiento DEBE contemplarse especialmente para menores
  que aún no cuentan con DNI. Su uso no reemplaza los requisitos legales
  de identificación; el sistema solo la registra como documento
  identificatorio temporal.

**Impacto en requisitos**: Esta decisión afecta a FR-AUT-017,
FR-EST-001, FR-EST-003, FR-DOC-001, FR-DOC-003 y FR-APO-001, que DEBEN
solicitar tipo y número de documento en lugar de solo número de DNI. La
unicidad a nivel de persona (FR-AUT-017) se basa en esta combinación.

## Clarifications

### Session 2026-11-28

- Q: Cuando se revocan todos los roles de una cuenta activa (FR-ROL-006), ¿el sistema debe desactivar la cuenta automáticamente o rechazar la operación de revocación? → A: Rechazar la operación. El sistema impide revocar el último rol de una cuenta activa e informa al administrador.
- Q: Cuando el estado de un estudiante cambia a retirado, trasladado o egresado (FR-EST-005), ¿el sistema debe cerrar automáticamente su asociación vigente a la sección? → A: Sí, cierre automático. El sistema cierra la asociación registrando la fecha de transición y el motivo correspondiente.
- Q: ¿El sistema debe soportar importación masiva de personas (CSV/Excel) en esta especificación, o es suficiente el registro individual? → A: Diferir a matrícula operativa. El registro individual es suficiente aquí; la importación masiva de estudiantes se definirá con la matrícula. Para docentes y personal (bajo volumen), el registro individual es viable.
- Q: ¿El sistema debe aplicar un límite máximo configurable de estudiantes por sección? → A: No en esta versión. El control de capacidad por sección se definirá en la especificación de matrícula operativa.
- Q: Cuando el sistema no puede entregar el correo de activación o recuperación, ¿qué comportamiento debe ofrecer? → A: Reintento automático configurable + reenvío manual. El sistema reintenta un número configurable de veces; si persiste el fallo, el administrador puede forzar el reenvío (activación) o el usuario puede solicitar un nuevo enlace (recuperación).
