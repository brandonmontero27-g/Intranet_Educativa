/**
 * Aprovisionamiento de roles PostgreSQL para Intranet Educativa.
 *
 * Separa la configuración de roles de las migraciones Prisma (resolución C01).
 * Usa PrismaClient con datasource override para conectar como superusuario.
 *
 * Compatible con PostgreSQL local y Supabase (session mode pooler).
 *
 * Uso:
 *   npx tsx scripts/setup-db-roles.ts pre    — Crear rol y CONNECT (antes de migrate)
 *   npx tsx scripts/setup-db-roles.ts post   — Privilegios + RLS policies (después de migrate)
 *   npx tsx scripts/setup-db-roles.ts all    — Ambas fases (por defecto)
 *
 * Requisitos:
 *   - DATABASE_URL_MIGRATIONS apuntando al superusuario (postgres)
 *   - DATABASE_URL con la contraseña del rol de aplicación
 *   - prisma generate ejecutado previamente
 *
 * Seguridad:
 *   - RLS permanece habilitado en todas las tablas
 *   - Políticas permisivas permiten acceso al rol intranet_app
 *   - audit_logs: solo SELECT + INSERT (UPDATE/DELETE denegados por RLS, GRANT y trigger)
 *   - _prisma_migrations: solo SELECT
 *   - Las políticas RLS no sustituyen la autorización contextual de canPerform;
 *     son una capa de defensa a nivel base de datos, no aislamiento entre usuarios
 *   - El trigger prevent_audit_log_modification protege audit_logs para todos los
 *     usuarios incluido el owner; sin embargo, un administrador con privilegios
 *     suficientes podría modificar o eliminar el trigger
 *
 * Notas Supabase:
 *   - Usar session mode pooler (puerto 5432) en DATABASE_URL_MIGRATIONS
 *   - CREATE ROLE puede estar restringido en proveedores administrados
 *   - Si CREATE ROLE falla, el script se detiene con error; no se usa postgres
 *     como alternativa permanente para el runtime de la aplicación
 */

import { PrismaClient, Prisma } from "@prisma/client";

const ROLE_NAME = "intranet_app";

const APP_TABLES = [
  "institutions",
  "education_levels",
  "grades",
  "sections",
  "academic_periods",
  "sub_periods",
  "persons",
  "user_accounts",
  "sessions",
  "password_reset_tokens",
  "login_attempts",
  "roles",
  "permissions",
  "role_permissions",
  "user_roles",
  "student_profiles",
  "student_section_associations",
  "student_state_transitions",
  "teacher_profiles",
  "teacher_section_assignments",
  "staff_profiles",
  "parent_profiles",
  "parent_student_links",
  "tutoring_assignments",
  "email_deliveries",
] as const;

const AUDIT_TABLE = "audit_logs";
const MIGRATIONS_TABLE = "_prisma_migrations";

function getMigrationUrl(): string {
  const url = process.env.DATABASE_URL_MIGRATIONS;
  if (!url) {
    throw new Error(
      "DATABASE_URL_MIGRATIONS no está definida. " +
        "Debe apuntar al superusuario (postgres)."
    );
  }
  return url;
}

function getAppRolePassword(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL no está definida.");
  }
  const parsed = new URL(url);
  const password = decodeURIComponent(parsed.password);
  if (!password) {
    throw new Error(
      "No se pudo extraer la contraseña del rol de aplicación desde DATABASE_URL."
    );
  }
  return password;
}

async function phasePre(prisma: PrismaClient, password: string): Promise<void> {
  console.log("=== Fase PRE-MIGRACIÓN ===");

  const escapedPw = password.replace(/'/g, "''");

  const roleCheck: Array<{ exists: boolean }> = await prisma.$queryRawUnsafe(
    `SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists`,
    ROLE_NAME
  );

  if (!roleCheck[0]!.exists) {
    try {
      await prisma.$executeRawUnsafe(
        `CREATE ROLE ${ROLE_NAME} WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD '${escapedPw}'`
      );
      console.log(
        `  ✓ Rol "${ROLE_NAME}" creado (LOGIN, sin privilegios administrativos).`
      );
    } catch {
      console.error(`  ✗ No se pudo crear el rol "${ROLE_NAME}".`);
      console.error("    CREATE ROLE está restringido en este proveedor.");
      console.error(
        "    BLOQUEADO: No se puede continuar sin el rol restringido."
      );
      console.error(
        "    Alternativa: crear el rol manualmente desde Supabase Dashboard"
      );
      console.error(
        "    (Database → Roles) o solicitar al soporte del proveedor."
      );
      throw new Error(
        `CREATE ROLE ${ROLE_NAME} falló. El script requiere un rol restringido; ` +
          "no se usa postgres como alternativa permanente para el runtime."
      );
    }
  } else {
    await prisma.$executeRawUnsafe(
      `ALTER ROLE ${ROLE_NAME} WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD '${escapedPw}'`
    );
    console.log(
      `  ✓ Rol "${ROLE_NAME}" ya existe — atributos y contraseña sincronizados.`
    );
  }

  const attrs: Array<{
    rolsuper: boolean;
    rolcreaterole: boolean;
    rolcreatedb: boolean;
    rolcanlogin: boolean;
    rolreplication: boolean;
    rolbypassrls: boolean;
  }> = await prisma.$queryRawUnsafe(
    `SELECT rolsuper, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = $1`,
    ROLE_NAME
  );
  if (attrs.length > 0) {
    const a = attrs[0]!;
    console.log(
      `  Atributos: LOGIN=${a.rolcanlogin} SUPERUSER=${a.rolsuper} BYPASSRLS=${a.rolbypassrls} ` +
        `CREATEROLE=${a.rolcreaterole} CREATEDB=${a.rolcreatedb} REPLICATION=${a.rolreplication}`
    );
    if (a.rolsuper || a.rolbypassrls || a.rolcreaterole) {
      throw new Error(
        `El rol "${ROLE_NAME}" tiene privilegios excesivos. Corregir manualmente.`
      );
    }
  }

  try {
    const dbResult: Array<{ current_database: string }> =
      await prisma.$queryRawUnsafe(`SELECT current_database()`);
    const dbName = dbResult[0]!.current_database;

    await prisma.$executeRawUnsafe(
      `GRANT CONNECT ON DATABASE "${dbName}" TO ${ROLE_NAME}`
    );
    console.log(`  ✓ CONNECT concedido en "${dbName}".`);
  } catch {
    console.warn(
      `  ⚠ GRANT CONNECT no disponible (restricción del proveedor). Continuando.`
    );
  }
}

async function ensureRlsEnabled(prisma: PrismaClient): Promise<void> {
  console.log("=== Verificar RLS habilitado ===");

  const allTables = [...APP_TABLES, AUDIT_TABLE, MIGRATIONS_TABLE];
  for (const table of allTables) {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY`
      );
    } catch {
      // Table may not exist yet in pre phase; ignore
    }
  }

  const rlsCheck: Array<{ relname: string; rls: boolean }> =
    await prisma.$queryRawUnsafe(
      `SELECT c.relname, c.relrowsecurity as rls
       FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
       WHERE n.nspname = 'public' AND c.relkind = 'r'
       ORDER BY c.relname`
    );

  let allEnabled = true;
  for (const row of rlsCheck) {
    if (!row.rls) {
      console.warn(`  ⚠ RLS deshabilitado en: ${row.relname}`);
      allEnabled = false;
    }
  }

  if (allEnabled) {
    console.log(`  ✓ RLS habilitado en las ${rlsCheck.length} tablas.`);
  }
}

async function createRlsPolicies(prisma: PrismaClient): Promise<void> {
  console.log("=== Crear políticas RLS para intranet_app ===");
  console.log(
    "  (Políticas permisivas: canPerform gestiona la autorización contextual)"
  );
  console.log(
    "  (Estas políticas NO proporcionan aislamiento entre usuarios finales)"
  );

  for (const table of APP_TABLES) {
    await prisma.$executeRawUnsafe(
      `DROP POLICY IF EXISTS intranet_app_access ON "public"."${table}"`
    );
    await prisma.$executeRawUnsafe(
      `CREATE POLICY intranet_app_access ON "public"."${table}" FOR ALL TO ${ROLE_NAME} USING (true) WITH CHECK (true)`
    );
  }
  console.log(
    `  ✓ Políticas ALL en ${APP_TABLES.length} tablas de la aplicación.`
  );

  await prisma.$executeRawUnsafe(
    `DROP POLICY IF EXISTS intranet_app_access ON "public"."${AUDIT_TABLE}"`
  );
  await prisma.$executeRawUnsafe(
    `DROP POLICY IF EXISTS intranet_app_audit_select ON "public"."${AUDIT_TABLE}"`
  );
  await prisma.$executeRawUnsafe(
    `DROP POLICY IF EXISTS intranet_app_audit_insert ON "public"."${AUDIT_TABLE}"`
  );
  await prisma.$executeRawUnsafe(
    `CREATE POLICY intranet_app_audit_select ON "public"."${AUDIT_TABLE}" FOR SELECT TO ${ROLE_NAME} USING (true)`
  );
  await prisma.$executeRawUnsafe(
    `CREATE POLICY intranet_app_audit_insert ON "public"."${AUDIT_TABLE}" FOR INSERT TO ${ROLE_NAME} WITH CHECK (true)`
  );
  console.log(
    "  ✓ Políticas SELECT + INSERT en audit_logs (sin UPDATE/DELETE)."
  );

  await prisma.$executeRawUnsafe(
    `DROP POLICY IF EXISTS intranet_app_access ON "public"."${MIGRATIONS_TABLE}"`
  );
  await prisma.$executeRawUnsafe(
    `DROP POLICY IF EXISTS intranet_app_migrations_read ON "public"."${MIGRATIONS_TABLE}"`
  );
  await prisma.$executeRawUnsafe(
    `CREATE POLICY intranet_app_migrations_read ON "public"."${MIGRATIONS_TABLE}" FOR SELECT TO ${ROLE_NAME} USING (true)`
  );
  console.log("  ✓ Política SELECT en _prisma_migrations.");
}

async function phasePost(prisma: PrismaClient): Promise<void> {
  console.log("=== Fase POST-MIGRACIÓN ===");

  await prisma.$executeRawUnsafe(
    `GRANT USAGE ON SCHEMA public TO ${ROLE_NAME}`
  );
  console.log("  ✓ USAGE en schema public concedido.");

  await prisma.$executeRawUnsafe(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ROLE_NAME}`
  );
  console.log("  ✓ CRUD concedido en todas las tablas existentes.");

  await prisma.$executeRawUnsafe(
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ROLE_NAME}`
  );
  console.log("  ✓ Uso de secuencias concedido.");

  await prisma.$executeRawUnsafe(
    `REVOKE UPDATE, DELETE, TRUNCATE ON ${AUDIT_TABLE} FROM ${ROLE_NAME}`
  );
  console.log("  ✓ REVOKE UPDATE/DELETE/TRUNCATE en audit_logs.");

  await prisma.$executeRawUnsafe(
    `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ${MIGRATIONS_TABLE} FROM ${ROLE_NAME}`
  );
  console.log(
    "  ✓ REVOKE INSERT/UPDATE/DELETE/TRUNCATE en _prisma_migrations."
  );

  await ensureRlsEnabled(prisma);
  await createRlsPolicies(prisma);
}

async function main(): Promise<void> {
  const phase = process.argv[2] ?? "all";

  if (!["pre", "post", "all"].includes(phase)) {
    console.error("Uso: npx tsx scripts/setup-db-roles.ts [pre|post|all]");
    process.exit(1);
  }

  const migrationUrl = getMigrationUrl();
  const password = getAppRolePassword();

  const prisma = new PrismaClient({
    datasources: { db: { url: migrationUrl } },
    log: [],
  });

  try {
    if (phase === "pre" || phase === "all") {
      await phasePre(prisma, password);
    }
    if (phase === "post" || phase === "all") {
      await phasePost(prisma);
    }
    console.log("\n✓ Aprovisionamiento completado exitosamente.");
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      console.error(`Error PostgreSQL [${err.code}]:`, err.message);
    } else if (err instanceof Error) {
      console.error("Error:", err.message);
    }
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
