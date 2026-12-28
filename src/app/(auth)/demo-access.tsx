"use client";

import { useActionState } from "react";
import { Loader2, PawPrint, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { demoSignIn } from "./actions";

const ICONS = { admin: ShieldCheck, vet: Stethoscope, recepcao: UserRound, tutor: PawPrint } as const;

type Account = { key: keyof typeof ICONS; label: string; description: string };

/** Botões para entrar na clínica de demonstração com um clique, um por perfil. */
export function DemoAccess({ accounts, tone = "light" }: { accounts: readonly Account[]; tone?: "light" | "card" }) {
  const [state, action, pending] = useActionState(demoSignIn, null);

  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className={cn("grid gap-2", tone === "card" ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2")}>
        {accounts.map((account) => {
          const Icon = ICONS[account.key];
          return (
            <button
              key={account.key}
              type="submit"
              name="perfil"
              value={account.key}
              disabled={pending}
              className={cn(
                "group flex flex-col items-start gap-1 rounded-xl p-4 text-left ring-1 transition disabled:opacity-60",
                tone === "card"
                  ? "bg-white ring-slate-200 hover:ring-teal-400 hover:shadow-md"
                  : "bg-slate-50 ring-slate-200 hover:bg-teal-50 hover:ring-teal-300",
              )}
            >
              <span className="flex w-full items-center gap-2 font-semibold text-slate-900">
                <Icon className="size-4 text-teal-600" aria-hidden />
                {account.label}
                {pending && <Loader2 className="ml-auto size-3.5 animate-spin text-slate-400" aria-hidden />}
              </span>
              <span className="text-xs text-slate-500">{account.description}</span>
            </button>
          );
        })}
      </div>
    </form>
  );
}
