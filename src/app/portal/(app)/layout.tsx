import Link from "next/link";
import { LogOut, MapPin, Phone } from "lucide-react";
import { Logo } from "@/components/logo";
import { requirePortalUser } from "@/lib/portal";
import { cn } from "@/lib/utils";
import { signOut } from "../../(auth)/actions";
import { switchClinic } from "./actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePortalUser();
  const { current } = user;

  return (
    <div className="flex flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo href="/portal" />
            <span className="hidden rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-teal-200 sm:inline">
              Portal do tutor
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 sm:inline">{user.name}</span>
            <form action={signOut}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                <LogOut className="size-4" aria-hidden /> Sair
              </button>
            </form>
          </div>
        </div>
        {user.links.length > 1 && (
          <nav aria-label="Clínicas" className="mx-auto flex max-w-5xl flex-wrap gap-2 px-6 pb-3">
            {user.links.map((l) => (
              <form key={l.clinicId} action={switchClinic}>
                <input type="hidden" name="clinicId" value={l.clinicId} />
                <button
                  type="submit"
                  aria-current={l.clinicId === current?.clinicId ? "true" : undefined}
                  className={cn(
                    "rounded-full px-3 py-1 text-sm ring-1 transition",
                    l.clinicId === current?.clinicId
                      ? "bg-teal-600 text-white ring-teal-600"
                      : "bg-white text-slate-700 ring-slate-300 hover:ring-teal-400",
                  )}
                >
                  {l.clinicName}
                </button>
              </form>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{children}</main>

      {current && (
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-5 text-sm text-slate-600">
            <Link href={`/clinica/${current.clinicSlug}`} className="font-medium text-slate-900 hover:text-teal-700">
              {current.clinicName}
            </Link>
            {current.clinicPhone && (
              <a href={`tel:${current.clinicPhone.replace(/\D/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                <Phone className="size-4 text-slate-400" aria-hidden /> {current.clinicPhone}
              </a>
            )}
            {current.clinicAddress && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-slate-400" aria-hidden /> {current.clinicAddress}
              </span>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
