import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Cadastrar clínica" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Cadastre sua clínica</h1>
      <p className="mt-1 text-sm text-slate-600">Você será o administrador e poderá convidar a equipe depois.</p>
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-slate-600">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-teal-700 hover:underline">Entrar</Link>
      </p>
    </>
  );
}
