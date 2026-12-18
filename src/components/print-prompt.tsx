"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { buttonClasses, Button } from "@/components/ui/button";

/** Pergunta, logo depois de uma ação (concluir atendimento, receber), se o usuário quer imprimir o documento. */
export function PrintPrompt({
  title,
  text,
  printHref,
  printLabel,
  closeHref,
}: {
  title: string;
  text: string;
  printHref: string;
  printLabel: string;
  /** Endereço sem o parâmetro que abriu a pergunta. */
  closeHref: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const close = () => {
    ref.current?.close();
    router.replace(closeHref, { scroll: false });
  };

  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="print-prompt-title"
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-900/40 open:animate-fade-in"
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
        <Printer className="size-5" aria-hidden />
      </span>
      <h2 id="print-prompt-title" className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">{text}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>Agora não</Button>
        <a href={printHref} target="_blank" rel="noopener" onClick={close} className={buttonClasses("primary")}>
          <Printer className="size-4" aria-hidden /> {printLabel}
        </a>
      </div>
    </dialog>
  );
}
