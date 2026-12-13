"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { logoutAction } from "@/app/(dashboard)/actions";
import { Button } from "@/components/ui/button";

export function Header() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleLogout() {
    startTransition(async () => {
      await logoutAction();
      router.push("/login");
      router.refresh();
    });
  }

  return (
    <header className="flex h-14 items-center border-b px-6">
      <div className="flex flex-1 items-center gap-4">
        <span className="text-sm font-medium md:hidden">
          Intranet Educativa
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          disabled={isPending}
        >
          {isPending ? "Cerrando..." : "Cerrar sesión"}
        </Button>
      </div>
    </header>
  );
}
