import { prisma } from "@/lib/db/client";
import { redirect } from "next/navigation";
import { InitializeForm } from "./initialize-form";

export const dynamic = "force-dynamic";

export default async function InicializarPage() {
  const accountCount = await prisma.userAccount.count();
  if (accountCount > 0) {
    redirect("/login");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Inicializar sistema
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure el primer superadministrador para comenzar a utilizar la
          Intranet Educativa.
        </p>
      </div>
      <InitializeForm />
    </div>
  );
}
