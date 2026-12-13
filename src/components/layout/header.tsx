export function Header() {
  return (
    <header className="flex h-14 items-center border-b px-6">
      <div className="flex flex-1 items-center gap-4">
        <span className="text-sm font-medium md:hidden">
          Intranet Educativa
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Usuario</span>
      </div>
    </header>
  );
}
