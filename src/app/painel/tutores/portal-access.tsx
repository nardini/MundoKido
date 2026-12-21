"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Link2, MessageCircle } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/form";
import { createPortalInvite, type InviteState } from "./portal-actions";

/** Gera o link de convite do portal e oferece copiar ou mandar pelo WhatsApp. */
export function PortalInvite({
  tutorId,
  tutorName,
  phone,
  clinicName,
  pending: hasPending,
}: {
  tutorId: string;
  tutorName: string;
  phone: string;
  clinicName: string;
  pending: { createdAt: string; expiresAt: string } | null;
}) {
  const [state, action, pending] = useActionState(createPortalInvite.bind(null, tutorId), null as InviteState);
  const [copied, setCopied] = useState(false);
  const link = state?.path ? `${window.location.origin}${state.path}` : null;

  const digits = phone.replace(/\D/g, "");
  const firstName = tutorName.split(" ")[0];
  const message = link
    ? `Olá, ${firstName}! A ${clinicName} agora tem o portal do tutor: lá você vê o histórico do seu pet e marca consultas online. Crie seu acesso por este link (vale 7 dias): ${link}`
    : "";

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      {link ? (
        <div className="space-y-3 rounded-xl bg-teal-50 p-4 ring-1 ring-teal-200">
          <p className="text-sm text-teal-900">
            Link de convite gerado. Ele vale por 7 dias e só pode ser usado uma vez.
          </p>
          <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-700 ring-1 ring-slate-200">{link}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={copy}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copiado" : "Copiar link"}
            </Button>
            {digits.length >= 10 && (
              <a
                href={`https://wa.me/55${digits}?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses("primary", "sm")}
              >
                <MessageCircle className="size-4" aria-hidden /> Enviar pelo WhatsApp
              </a>
            )}
          </div>
        </div>
      ) : (
        <form action={action} className="space-y-3">
          {hasPending && (
            <p className="text-sm text-slate-600">
              <Badge className="mr-2 bg-amber-50 text-amber-800 ring-amber-200">Convite pendente</Badge>
              Gerado em {hasPending.createdAt}, vale até {hasPending.expiresAt}. Por segurança o link só aparece na hora em que é
              gerado: se o tutor perdeu, gere um novo.
            </p>
          )}
          <Button type="submit" variant={hasPending ? "secondary" : "primary"} size="sm" disabled={pending}>
            <Link2 className="size-4" aria-hidden />
            {pending ? "Gerando..." : hasPending ? "Gerar novo link" : "Convidar para o portal"}
          </Button>
        </form>
      )}
    </div>
  );
}
