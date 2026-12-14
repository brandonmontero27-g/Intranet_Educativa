import { ActivateAccountForm } from "./activate-form";

export default async function ActivarCuentaPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = params.token ?? "";

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Activar cuenta</h1>
          <p className="text-sm text-muted-foreground">
            Establezca su contraseña para activar su cuenta.
          </p>
        </div>
        <ActivateAccountForm token={token} />
      </div>
    </div>
  );
}
