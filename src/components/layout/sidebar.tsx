import Link from "next/link";

interface NavSection {
  title: string;
  items: { href: string; label: string }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Principal",
    items: [{ href: "/dashboard", label: "Inicio" }],
  },
  {
    title: "Institución",
    items: [
      { href: "/institucion", label: "Configuración" },
      { href: "/periodos", label: "Periodos académicos" },
      { href: "/roles", label: "Roles y permisos" },
    ],
  },
  {
    title: "Personas",
    items: [
      { href: "/usuarios", label: "Usuarios" },
      { href: "/estudiantes", label: "Estudiantes" },
      { href: "/docentes", label: "Docentes" },
      { href: "/personal", label: "Personal administrativo" },
    ],
  },
  {
    title: "Apoderados",
    items: [
      { href: "/padres", label: "Gestión de apoderados" },
      { href: "/padres/vinculos", label: "Vinculaciones" },
      { href: "/padres/portal", label: "Portal de consulta" },
    ],
  },
  {
    title: "Sistema",
    items: [{ href: "/auditoria", label: "Registro de auditoría" }],
  },
];

export function SidebarContent() {
  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"
            />
          </svg>
        </div>
        <span className="text-sm font-semibold tracking-tight text-sidebar-foreground">
          Intranet Educativa
        </span>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="mb-4">
            <h3 className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
              {section.title}
            </h3>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center rounded-md px-3 py-2 text-[13px] font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden md:flex md:w-64 md:flex-col bg-sidebar text-sidebar-foreground">
      <SidebarContent />
    </aside>
  );
}
