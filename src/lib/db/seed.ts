import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SYSTEM_ROLES = [
  {
    name: "superadmin",
    displayName: "Superadministrador",
    description: "Acceso total al sistema. Gestión multiinstitucional futura.",
  },
  {
    name: "director",
    displayName: "Director",
    description: "Acceso completo a la institución asignada.",
  },
  {
    name: "admin_institucional",
    displayName: "Administrador institucional",
    description: "Administración operativa de la institución.",
  },
  {
    name: "personal_administrativo",
    displayName: "Personal administrativo",
    description: "Funciones administrativas según permisos asignados.",
  },
  {
    name: "docente",
    displayName: "Docente",
    description: "Acceso a secciones asignadas y sus estudiantes.",
  },
  {
    name: "tutor",
    displayName: "Tutor",
    description: "Acceso a grupos de tutoría asignados.",
  },
  {
    name: "padre",
    displayName: "Padre o apoderado",
    description:
      "Acceso a información de estudiantes vinculados y autorizados.",
  },
  {
    name: "estudiante",
    displayName: "Estudiante",
    description: "Acceso a información propia.",
  },
] as const;

const PERMISSIONS = [
  // Módulo: institution
  {
    code: "institution:view",
    description: "Ver información institucional",
    module: "institution",
  },
  {
    code: "institution:edit",
    description: "Editar información institucional",
    module: "institution",
  },
  {
    code: "institution:manage-levels",
    description: "Gestionar niveles educativos, grados y secciones",
    module: "institution",
  },

  // Módulo: academic-periods
  {
    code: "periods:view",
    description: "Ver periodos académicos",
    module: "academic-periods",
  },
  {
    code: "periods:manage",
    description: "Crear, activar y cerrar periodos académicos",
    module: "academic-periods",
  },

  // Módulo: identity
  {
    code: "persons:create",
    description: "Registrar personas en el sistema",
    module: "identity",
  },
  {
    code: "persons:edit",
    description: "Editar datos de identidad de personas",
    module: "identity",
  },

  // Módulo: auth
  {
    code: "accounts:create",
    description: "Crear cuentas de usuario",
    module: "auth",
  },
  {
    code: "accounts:deactivate",
    description: "Desactivar cuentas de usuario",
    module: "auth",
  },
  {
    code: "accounts:reactivate",
    description: "Reactivar cuentas desactivadas",
    module: "auth",
  },

  // Módulo: authorization
  {
    code: "roles:assign",
    description: "Asignar roles a usuarios",
    module: "authorization",
  },
  {
    code: "roles:revoke",
    description: "Revocar roles de usuarios",
    module: "authorization",
  },

  // Módulo: students
  {
    code: "students:list",
    description: "Ver lista de estudiantes",
    module: "students",
  },
  {
    code: "students:read-profile",
    description: "Ver expediente completo de estudiante",
    module: "students",
  },
  {
    code: "students:create",
    description: "Registrar estudiantes",
    module: "students",
  },
  {
    code: "students:edit",
    description: "Editar información de estudiantes",
    module: "students",
  },
  {
    code: "students:manage-status",
    description: "Cambiar estado de estudiantes",
    module: "students",
  },
  {
    code: "students:assign-section",
    description: "Asociar estudiantes a secciones",
    module: "students",
  },

  // Módulo: teachers
  {
    code: "teachers:list",
    description: "Ver lista de docentes",
    module: "teachers",
  },
  {
    code: "teachers:create",
    description: "Registrar docentes",
    module: "teachers",
  },
  {
    code: "teachers:edit",
    description: "Editar información de docentes",
    module: "teachers",
  },
  {
    code: "teachers:manage-status",
    description: "Cambiar estado de docentes",
    module: "teachers",
  },
  {
    code: "teachers:assign-section",
    description: "Asignar docentes a secciones",
    module: "teachers",
  },

  // Módulo: staff
  {
    code: "staff:list",
    description: "Ver lista de personal administrativo",
    module: "staff",
  },
  {
    code: "staff:create",
    description: "Registrar personal administrativo",
    module: "staff",
  },
  {
    code: "staff:edit",
    description: "Editar información de personal administrativo",
    module: "staff",
  },
  {
    code: "staff:manage-status",
    description: "Cambiar estado de personal administrativo",
    module: "staff",
  },

  // Módulo: parents
  {
    code: "parents:list",
    description: "Ver lista de padres/apoderados",
    module: "parents",
  },
  {
    code: "parents:create",
    description: "Registrar padres/apoderados",
    module: "parents",
  },
  {
    code: "parents:review-link",
    description: "Revisar y autorizar vínculos padre-estudiante",
    module: "parents",
  },
  {
    code: "parents:revoke-link",
    description: "Revocar vínculos padre-estudiante",
    module: "parents",
  },

  // Módulo: tutoring
  {
    code: "tutoring:assign",
    description: "Asignar tutores a grupos",
    module: "tutoring",
  },
  {
    code: "tutoring:view-own",
    description: "Ver grupos de tutoría propios",
    module: "tutoring",
  },

  // Módulo: audit
  {
    code: "audit:read",
    description: "Consultar registros de auditoría",
    module: "audit",
  },
] as const;

type RoleName = (typeof SYSTEM_ROLES)[number]["name"];

const ROLE_PERMISSIONS: Record<RoleName, readonly string[]> = {
  superadmin: PERMISSIONS.map((p) => p.code),
  director: PERMISSIONS.map((p) => p.code).filter(
    (c) => c !== "accounts:deactivate" && c !== "accounts:reactivate"
  ),
  admin_institucional: [
    "institution:view",
    "institution:manage-levels",
    "periods:view",
    "periods:manage",
    "persons:create",
    "persons:edit",
    "accounts:create",
    "accounts:deactivate",
    "accounts:reactivate",
    "roles:assign",
    "roles:revoke",
    "students:list",
    "students:read-profile",
    "students:create",
    "students:edit",
    "students:manage-status",
    "students:assign-section",
    "teachers:list",
    "teachers:create",
    "teachers:edit",
    "teachers:manage-status",
    "teachers:assign-section",
    "staff:list",
    "staff:create",
    "staff:edit",
    "staff:manage-status",
    "parents:list",
    "parents:create",
    "parents:review-link",
    "parents:revoke-link",
    "tutoring:assign",
    "audit:read",
  ],
  personal_administrativo: [
    "institution:view",
    "periods:view",
    "persons:create",
    "students:list",
    "students:read-profile",
    "students:create",
    "students:edit",
    "students:assign-section",
    "teachers:list",
    "teachers:create",
    "teachers:edit",
    "staff:list",
    "parents:list",
    "parents:create",
    "parents:review-link",
  ],
  docente: [
    "institution:view",
    "periods:view",
    "students:list",
    "students:read-profile",
  ],
  tutor: [
    "institution:view",
    "periods:view",
    "students:list",
    "students:read-profile",
    "tutoring:view-own",
  ],
  padre: ["institution:view", "students:read-profile"],
  estudiante: ["institution:view"],
};

async function seed() {
  console.log("Seeding roles and permissions...");

  await prisma.$transaction(
    async (tx) => {
      const roleMap = new Map<string, string>();
      for (const role of SYSTEM_ROLES) {
        const created = await tx.role.upsert({
          where: { name: role.name },
          update: {
            displayName: role.displayName,
            description: role.description,
          },
          create: {
            name: role.name,
            displayName: role.displayName,
            description: role.description,
            isSystem: true,
          },
        });
        roleMap.set(role.name, created.id);
        console.log(`  Role: ${role.name} (${created.id})`);
      }

      const permMap = new Map<string, string>();
      for (const perm of PERMISSIONS) {
        const created = await tx.permission.upsert({
          where: { code: perm.code },
          update: {
            description: perm.description,
            module: perm.module,
          },
          create: {
            code: perm.code,
            description: perm.description,
            module: perm.module,
          },
        });
        permMap.set(perm.code, created.id);
      }
      console.log(`  Permissions: ${permMap.size} created/updated`);

      const rpData: { roleId: string; permissionId: string }[] = [];
      for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSIONS)) {
        const roleId = roleMap.get(roleName);
        if (!roleId) continue;
        for (const code of permCodes) {
          const permId = permMap.get(code);
          if (!permId) continue;
          rpData.push({ roleId, permissionId: permId });
        }
      }
      await tx.rolePermission.createMany({
        data: rpData,
        skipDuplicates: true,
      });
      console.log(`  Role-permission assignments: ${rpData.length} created`);
    },
    { timeout: 60000, maxWait: 10000 }
  );

  console.log("Seed completed successfully.");
}

seed()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
