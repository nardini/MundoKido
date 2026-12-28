import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Clock,
  PackageSearch,
  PawPrint,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme";
import { buttonClasses } from "@/components/ui/button";
import { DEMO_ACCOUNTS, isDemoEnabled } from "@/lib/demo";
import { DemoAccess } from "./(auth)/demo-access";

export const dynamic = "force-dynamic";

const features = [
  { icon: CalendarDays, title: "Agenda visual", text: "Mês, semana e dia, com cores por status e o atendimento a um clique." },
  { icon: Users, title: "Tutores e pets", text: "Ficha completa de cada animal, com histórico de consultas e aviso de cadastro duplicado." },
  { icon: Stethoscope, title: "Prontuário", text: "Queixa, exame, diagnóstico, conduta e cada medicamento aplicado, com dose e via." },
  { icon: PackageSearch, title: "Estoque inteligente", text: "Lotes com validade, baixa automática ao aplicar e alternativas similares quando algo acaba." },
  { icon: ClipboardList, title: "Painel do administrador", text: "Consultas por dia, comparecimento, produtividade da equipe e produtos mais usados." },
  { icon: ShieldCheck, title: "Equipe e permissões", text: "Admin, veterinário e recepção, cada um vendo só o que precisa." },
];

const screens = [
  { src: "/telas/agenda.webp", alt: "Agenda do mês com consultas coloridas por status", title: "Agenda", text: "Veja o mês inteiro, os feriados e os dias de plantão de relance." },
  { src: "/telas/consulta.webp", alt: "Painel lateral com os detalhes de uma consulta", title: "Consulta ao lado", text: "Confirme, remarque ou inicie o atendimento sem sair da agenda." },
  { src: "/telas/painel.webp", alt: "Painel do administrador com gráficos", title: "Painel", text: "Os números da clínica nos últimos 30 dias, sem planilha." },
  { src: "/telas/estoque.webp", alt: "Estoque com alertas de produtos acabando e vencidos", title: "Estoque", text: "Alertas de estoque baixo, vencido e a vencer antes que falte." },
];

const highlights = [
  { icon: BellRing, text: "Alertas de estoque e validade na tela inicial" },
  { icon: Clock, text: "Horário de funcionamento e feriados direto na agenda" },
  { icon: Building2, text: "Várias clínicas no mesmo sistema, cada uma com seus dados" },
  { icon: PawPrint, text: "Portal do tutor: histórico do pet e agendamento online" },
];

export default async function Home() {
  const demo = await isDemoEnabled();

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Logo />
          <nav className="flex items-center gap-1 text-sm">
            <a href="#recursos" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-slate-900 sm:block">Recursos</a>
            <a href="#telas" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-slate-900 sm:block">Telas</a>
            {demo && <a href="#demo" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-slate-900 sm:block">Demonstração</a>}
            <ThemeToggle />
            <Link href="/entrar" className={buttonClasses("primary", "md", "ml-2")}>Entrar</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[520px] bg-gradient-to-b from-teal-50 to-transparent" />
          <div className="mx-auto max-w-6xl px-6 pt-20 pb-12 text-center sm:pt-24">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-medium text-teal-700 shadow-xs ring-1 ring-teal-200">
              <span className="size-1.5 rounded-full bg-teal-500" aria-hidden />
              Gestão completa para clínicas veterinárias
            </p>
            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-balance text-slate-900 sm:text-6xl">
              Sua clínica organizada, do agendamento ao estoque.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-slate-600">
              Agenda, prontuário, tutores e pets, medicamentos aplicados e estoque em um só lugar, para a equipe cuidar do
              que importa: os animais.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              {demo ? (
                <a href="#demo" className={buttonClasses("primary", "lg")}>
                  Testar a demonstração <ArrowRight className="size-4" aria-hidden />
                </a>
              ) : (
                <Link href="/entrar" className={buttonClasses("primary", "lg")}>Acessar o sistema</Link>
              )}
              <a href="#recursos" className={buttonClasses("secondary", "lg")}>Conhecer os recursos</a>
            </div>
          </div>
          <div className="mx-auto max-w-5xl px-6 pb-20">
            <div className="overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl ring-1 shadow-teal-900/10 ring-slate-200">
              <Image
                src="/telas/agenda.webp"
                alt="Agenda do Vet Clin mostrando o mês com consultas coloridas"
                width={1400}
                height={1000}
                priority
                className="rounded-xl"
              />
            </div>
          </div>
        </section>

        <section id="recursos" className="scroll-mt-16 border-t border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">Tudo o que a clínica usa no dia a dia</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
              Cada parte conversa com a outra: o medicamento aplicado no atendimento já sai do estoque, e a consulta concluída
              aparece no painel.
            </p>
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl p-6 ring-1 ring-slate-200 transition hover:shadow-md hover:ring-teal-200">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{text}</p>
                </div>
              ))}
            </div>
            <ul className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-slate-700">
              {highlights.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon className="size-4 text-teal-600" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="telas" className="scroll-mt-16 py-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">Por dentro do sistema</h2>
            <div className="mt-12 grid gap-10 md:grid-cols-2">
              {screens.map((screen) => (
                <figure key={screen.src} className="space-y-4">
                  <div className="overflow-hidden rounded-2xl bg-white p-1 shadow-lg ring-1 ring-slate-200">
                    <Image src={screen.src} alt={screen.alt} width={1400} height={1000} className="aspect-[7/5] rounded-xl object-cover object-top" />
                  </div>
                  <figcaption>
                    <p className="font-semibold text-slate-900">{screen.title}</p>
                    <p className="text-sm text-slate-600">{screen.text}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {demo && (
          <section id="demo" className="scroll-mt-16 border-t border-slate-200 bg-teal-50/60 py-20">
            <div className="mx-auto max-w-4xl px-6 text-center">
              <h2 className="text-3xl font-bold tracking-tight text-slate-900">Experimente agora, sem cadastro</h2>
              <p className="mx-auto mt-3 max-w-2xl text-slate-600">
                Entre na Clínica Demo com um dos perfis. Os dados são fictícios e você pode mexer à vontade.
              </p>
              <div className="mt-8">
                <DemoAccess accounts={DEMO_ACCOUNTS} tone="card" />
              </div>
              <p className="mt-6 text-sm text-slate-600">
                Cada clínica também ganha uma página pública com contato e horário:{" "}
                <Link href="/clinica/clinica-demo" className="font-medium text-teal-700 hover:underline">ver a da Clínica Demo</Link>
              </p>
              <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-600">
                {["Consultas marcadas para os próximos dias", "Estoque com alertas de verdade", "30 dias de histórico no painel"].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="size-4 text-teal-600" aria-hidden /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-sm text-slate-500">
          <Logo />
          <p>© {new Date().getFullYear()} Vet Clin · Gestão para clínicas veterinárias</p>
        </div>
      </footer>
    </div>
  );
}
