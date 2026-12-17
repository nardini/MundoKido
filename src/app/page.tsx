import Link from "next/link";
import { CalendarDays, ClipboardList, PackageSearch, ShieldCheck, Stethoscope, Users } from "lucide-react";
import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";

const features = [
  { icon: CalendarDays, title: "Agenda de consultas", text: "Agenda por veterinário, confirmações e visão do dia em um clique." },
  { icon: Users, title: "Tutores e pets", text: "Cadastro completo de tutores e animais, com histórico sempre à mão." },
  { icon: Stethoscope, title: "Prontuário", text: "Registro de atendimentos e de cada medicamento ministrado." },
  { icon: PackageSearch, title: "Estoque", text: "Entradas, saídas, validade e alerta de estoque baixo." },
  { icon: ClipboardList, title: "Painel do administrador", text: "Números da clínica, atendimentos e movimentação em tempo real." },
  { icon: ShieldCheck, title: "Equipe e permissões", text: "Perfis de administrador, veterinário e recepção, cada um com seu acesso." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Logo />
          <nav className="flex items-center gap-2">
            <Link href="/entrar" className={buttonClasses("ghost")}>Entrar</Link>
            <Link href="/criar-conta" className={buttonClasses("primary")}>Cadastrar clínica</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-6 py-20 text-center sm:py-28">
          <p className="mb-4 inline-block rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-700 ring-1 ring-teal-200">
            Gestão veterinária simples e moderna
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
            Sua clínica veterinária organizada, do agendamento ao estoque.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
            O Vet Clin reúne agenda, prontuário, cadastro de tutores e pets, controle de medicamentos e estoque em um só lugar,
            para a equipe cuidar do que importa: os animais.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/criar-conta" className={buttonClasses("primary", "lg")}>Começar agora</Link>
            <Link href="/entrar" className={buttonClasses("secondary", "lg")}>Já tenho conta</Link>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto grid max-w-6xl gap-6 px-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl p-6 ring-1 ring-slate-200">
                <span className="flex size-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h2 className="mt-4 font-semibold text-slate-900">{title}</h2>
                <p className="mt-2 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} Vet Clin
      </footer>
    </div>
  );
}
