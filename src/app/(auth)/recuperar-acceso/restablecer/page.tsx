import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export default function RestablecerPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Restablecer contraseña
        </h1>
        <p className="text-sm text-muted-foreground">
          Ingresa tu nueva contraseña para restablecer el acceso a tu cuenta.
        </p>
      </div>
      <Suspense>
        <ResetForm />
      </Suspense>
    </div>
  );
}
