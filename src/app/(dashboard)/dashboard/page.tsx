import Link from "next/link";

const MODULES = [
  {
    title: "Estudiantes",
    description: "Gestión de expedientes estudiantiles",
    href: "/estudiantes",
  },
  {
    title: "Docentes",
    description: "Perfiles, asignaciones y estado",
    href: "/docentes",
  },
  {
    title: "Personal",
    description: "Personal administrativo",
    href: "/personal",
  },
  {
    title: "Apoderados",
    description: "Vinculación y portal de consulta",
    href: "/padres",
  },
  {
    title: "Periodos",
    description: "Configuración de periodos académicos",
    href: "/periodos",
  },
  {
    title: "Usuarios",
    description: "Cuentas y activación",
    href: "/usuarios",
  },
  {
    title: "Roles",
    description: "Roles y permisos del sistema",
    href: "/roles",
  },
  {
    title: "Auditoría",
    description: "Registro de operaciones",
    href: "/auditoria",
  },
];

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Panel principal
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acceso a los módulos de la Intranet Educativa
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {MODULES.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="group rounded-lg border border-border bg-card p-5 transition-all hover:border-primary/30 hover:shadow-sm"
          >
            <h2 className="text-sm font-semibold text-foreground group-hover:text-primary">
              {mod.title}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {mod.description}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
