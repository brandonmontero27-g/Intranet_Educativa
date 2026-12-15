import Link from "next/link";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Inicio" },
  { href: "/institucion", label: "Institución" },
  { href: "/usuarios", label: "Usuarios" },
  { href: "/periodos", label: "Periodos académicos" },
  { href: "/roles", label: "Roles y permisos" },
  { href: "/estudiantes", label: "Estudiantes" },
  { href: "/docentes", label: "Docentes" },
  { href: "/personal", label: "Personal" },
  { href: "/padres", label: "Padres" },
  { href: "/padres/vinculos", label: "Vinculaciones" },
  { href: "/padres/portal", label: "Portal padres" },
] as const;

export function Sidebar() {
  return (
    <aside className="hidden md:flex md:w-64 md:flex-col border-r bg-muted/30">
      <div className="flex h-14 items-center border-b px-4">
        <span className="text-sm font-semibold tracking-tight">
          Intranet Educativa
        </span>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
