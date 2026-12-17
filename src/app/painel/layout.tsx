import { LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/lib/session";
import { signOut } from "../(auth)/actions";
import { PanelNav } from "./nav";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-6 border-b border-slate-200 bg-white p-4 md:w-64 md:border-r md:border-b-0">
        <div>
          <Logo href="/painel" />
          <p className="mt-2 truncate text-xs text-slate-500">{user.clinicName ?? "Administração do sistema"}</p>
        </div>
        <PanelNav role={user.role} />
        <div className="mt-auto border-t border-slate-200 pt-4">
          <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
          <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
          <form action={signOut} className="mt-3">
            <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
              <LogOut className="size-4" aria-hidden /> Sair
            </Button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-6 md:p-10">{children}</main>
    </div>
  );
}
