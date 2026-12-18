import type { Metadata } from "next";
import Link from "next/link";
import { DEMO_ACCOUNTS, isDemoEnabled } from "@/lib/demo";
import { DemoAccess } from "../demo-access";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage() {
  const demo = await isDemoEnabled();
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Entrar</h1>
      <p className="mt-1 text-sm text-slate-600">Acesse o painel da sua clínica.</p>
      <SignInForm />
      {demo && (
        <div className="mt-8 border-t border-slate-200 pt-6">
          <p className="mb-3 text-sm font-medium text-slate-700">Só quer conhecer? Entre na clínica de demonstração:</p>
          <DemoAccess accounts={DEMO_ACCOUNTS} />
        </div>
      )}
      <p className="mt-6 text-center text-sm text-slate-600">
        Ainda não tem acesso? Peça ao administrador da sua clínica.{" "}
        <Link href="/" className="font-medium text-teal-700 hover:underline">Voltar ao início</Link>
      </p>
    </>
  );
}
