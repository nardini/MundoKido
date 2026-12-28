import type { Metadata } from "next";
import Link from "next/link";
import { PawPrint } from "lucide-react";
import { Logo } from "@/components/logo";
import { findValidInvite } from "@/lib/portal";
import { AcceptInviteForm } from "./form";

export const metadata: Metadata = { title: "Convite para o portal do tutor", robots: { index: false } };

function petList(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}` : names[0];
}

export default async function InvitePage({ params }: PageProps<"/portal/convite/[token]">) {
  const { token } = await params;
  const invite = await findValidInvite(token);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <Logo className="mb-8" />
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        {invite ? (
          <>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-700 ring-1 ring-teal-200">
              <PawPrint className="size-4" aria-hidden /> Portal do tutor
            </p>
            <h1 className="text-2xl font-bold tracking-tight">Olá, {invite.tutor.name.split(" ")[0]}!</h1>
            <p className="mt-2 text-sm text-slate-600">
              A <span className="font-medium text-slate-900">{invite.clinic.name}</span> convidou você para o portal do tutor.
              {" "}Lá você acompanha o histórico {invite.tutor.pets.length > 0 ? `de ${petList(invite.tutor.pets.map((p) => p.name))}` : "dos seus pets"} e
              marca consultas online.
            </p>
            <AcceptInviteForm token={token} name={invite.tutor.name} email={invite.tutor.email ?? ""} />
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight">Convite inválido</h1>
            <p className="mt-2 text-sm text-slate-600">
              Este link não vale mais: ele já foi usado ou venceu. Peça um novo convite para a clínica. Se você já criou seu acesso,
              é só entrar.
            </p>
            <Link href="/entrar" className="mt-6 inline-block font-medium text-teal-700 hover:underline">Ir para a tela de entrada</Link>
          </>
        )}
      </div>
    </div>
  );
}
