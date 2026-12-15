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
 *   npx tsx scripts/setup-db-roles.ts post   — Privilegios sobre tablas (después de migrate)
 *   npx tsx scripts/setup-db-roles.ts all    — Ambas fases (por defecto)
 *
 * Requisitos:
 *   - DATABASE_URL_MIGRATIONS apuntando al superusuario (postgres)
 *   - DATABASE_URL con la contraseña del rol de aplicación
 *   - prisma generate ejecutado previamente
 *
 * Notas Supabase:
 *   - Usar session mode pooler (puerto 5432) en DATABASE_URL_MIGRATIONS
 *   - CREATE ROLE puede estar restringido; el script maneja el error
 *   - RLS se desactiva en las tablas de la aplicación (usamos canPerform)
 */

import { PrismaClient, Prisma } from "@prisma/client";

const ROLE_NAME = "intranet_app";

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
        `CREATE ROLE ${ROLE_NAME} WITH LOGIN PASSWORD '${escapedPw}'`
      );
      console.log(`  ✓ Rol "${ROLE_NAME}" creado.`);
    } catch (err) {
      console.warn(
        `  ⚠ No se pudo crear el rol "${ROLE_NAME}" (puede estar restringido en proveedores administrados).`
      );
      console.warn(
        `    En Supabase: la aplicación usará el usuario postgres del proyecto.`
      );
      console.warn(
        `    Los REVOKE de auditoría se aplicarán igualmente en la fase POST.`
      );
      return;
    }
  } else {
    await prisma.$executeRawUnsafe(
      `ALTER ROLE ${ROLE_NAME} WITH PASSWORD '${escapedPw}'`
    );
    console.log(`  ✓ Rol "${ROLE_NAME}" ya existe — contraseña sincronizada.`);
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

async function disableRlsOnAppTables(prisma: PrismaClient): Promise<void> {
  console.log("=== Desactivar RLS en tablas de la aplicación ===");
  console.log(
    "  (La aplicación usa canPerform para autorización, no RLS de PostgreSQL)"
  );

  const tables: Array<{ tablename: string }> = await prisma.$queryRawUnsafe(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename != '_prisma_migrations'`
  );

  for (const { tablename } of tables) {
    try {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "public"."${tablename}" DISABLE ROW LEVEL SECURITY`
      );
    } catch {
      // Puede fallar si la tabla no tiene RLS; ignorar
    }
  }
  console.log(`  ✓ RLS desactivado en ${tables.length} tablas.`);
}

async function phasePost(prisma: PrismaClient): Promise<void> {
  console.log("=== Fase POST-MIGRACIÓN ===");

  try {
    await prisma.$executeRawUnsafe(
      `GRANT USAGE ON SCHEMA public TO ${ROLE_NAME}`
    );
    console.log("  ✓ USAGE en schema public concedido.");
  } catch {
    console.warn(
      `  ⚠ GRANT USAGE falló (el rol "${ROLE_NAME}" puede no existir en este proveedor). Continuando con REVOKE de auditoría.`
    );
  }

  try {
    await prisma.$executeRawUnsafe(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ROLE_NAME}`
    );
    console.log("  ✓ CRUD concedido en todas las tablas existentes.");

    await prisma.$executeRawUnsafe(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ROLE_NAME}`
    );
    console.log("  ✓ Uso de secuencias concedido.");

    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${ROLE_NAME}`
    );
    console.log(
      "  ✓ Privilegios por defecto para tablas futuras configurados."
    );

    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT USAGE, SELECT ON SEQUENCES TO ${ROLE_NAME}`
    );
    console.log(
      "  ✓ Privilegios por defecto para secuencias futuras configurados."
    );

    await prisma.$executeRawUnsafe(
      `REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM ${ROLE_NAME}`
    );
    console.log("  ✓ REVOKE UPDATE/DELETE/TRUNCATE en audit_logs aplicado.");

    await prisma.$executeRawUnsafe(
      `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON _prisma_migrations FROM ${ROLE_NAME}`
    );
    console.log(
      "  ✓ REVOKE INSERT/UPDATE/DELETE/TRUNCATE en _prisma_migrations aplicado."
    );
  } catch {
    console.warn(
      `  ⚠ Algunos GRANT/REVOKE fallaron (el rol "${ROLE_NAME}" puede no existir).`
    );
    console.warn(
      "    En Supabase: el usuario postgres del proyecto ya tiene acceso completo."
    );
    console.warn(
      "    La inmutabilidad de auditoría se garantiza por el trigger prevent_audit_log_modification."
    );
  }

  await disableRlsOnAppTables(prisma);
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
