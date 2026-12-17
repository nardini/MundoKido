import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default function SignInPage() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Entrar</h1>
      <p className="mt-1 text-sm text-slate-600">Acesse o painel da sua clínica.</p>
      <SignInForm />
      <p className="mt-6 text-center text-sm text-slate-600">
        Ainda não tem acesso? Peça ao administrador da sua clínica.{" "}
        <Link href="/" className="font-medium text-teal-700 hover:underline">Voltar ao início</Link>
      </p>
    </>
  );
}
