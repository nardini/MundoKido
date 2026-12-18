"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { registerPrescriptionPrint } from "@/app/painel/prontuario/actions";

/** Barra (escondida na impressão) que registra a impressão no histórico e abre a janela de impressão. */
export function PrintBar({ recordId, autoPrint, backHref }: { recordId: string; autoPrint: boolean; backHref: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const print = () =>
    start(async () => {
      setError(null);
      const result = await registerPrescriptionPrint(recordId);
      if (!result.ok) {
        setError("Não foi possível registrar a impressão. Tente de novo.");
        return;
      }
      window.print();
    });

  useEffect(() => {
    if (!autoPrint || started.current) return;
    started.current = true;
    print();
    // Só na primeira abertura com ?imprimir=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPrint]);

  return (
    <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3 px-6 py-3">
        <a href={backHref} className="text-sm text-slate-600 hover:text-teal-700">← Voltar ao atendimento</a>
        <div className="flex items-center gap-3">
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Button onClick={print} disabled={pending}>
            <Printer className="size-4" aria-hidden /> {pending ? "Preparando..." : "Imprimir"}
          </Button>
        </div>
      </div>
    </div>
  );
}
