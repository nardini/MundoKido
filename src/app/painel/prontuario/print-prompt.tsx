"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { buttonClasses, Button } from "@/components/ui/button";

/** Pergunta, logo depois de concluir o atendimento, se o usuário quer imprimir o receituário. */
export function PrintPrompt({ recordId, count }: { recordId: string; count: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const close = () => {
    ref.current?.close();
    router.replace(`/painel/prontuario/${recordId}`, { scroll: false });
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
      <h2 id="print-prompt-title" className="mt-4 text-lg font-semibold">Imprimir o receituário?</h2>
      <p className="mt-1 text-sm text-slate-600">
        O atendimento foi concluído com {count} {count === 1 ? "medicamento" : "medicamentos"}. Você pode imprimir agora ou
        depois, pelo botão Receituário nesta página.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>Agora não</Button>
        <a
          href={`/imprimir/receituario/${recordId}?imprimir=1`}
          target="_blank"
          rel="noopener"
          onClick={close}
          className={buttonClasses("primary")}
        >
          <Printer className="size-4" aria-hidden /> Imprimir receituário
        </a>
      </div>
    </dialog>
  );
}
