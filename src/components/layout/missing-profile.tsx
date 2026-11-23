import { LogOut } from "lucide-react";

import { signOutAction } from "@/actions/auth";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

type MissingProfileProps = {
  email: string | null;
};

export function MissingProfile({ email }: MissingProfileProps) {
  return (
    <div className="flex min-h-svh flex-1 flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm">
        <Brand />

        <h1 className="mt-8 text-xl font-extrabold">Cuenta sin perfil</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          La sesión es válida{email ? ` para ${email}` : ""}, pero la cuenta no
          tiene un perfil de Fit IA asociado. Un administrador debe crear el
          usuario con el rol correspondiente.
        </p>

        <form action={signOutAction} className="mt-6">
          <Button type="submit" variant="outline" className="w-full">
            <LogOut className="size-4" aria-hidden="true" />
            Cerrar sesión
          </Button>
        </form>
      </div>
    </div>
  );
}
