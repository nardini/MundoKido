import Link from "next/link";
import { PawPrint } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-semibold tracking-tight text-slate-900", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-teal-600 text-white">
        <PawPrint className="size-5" aria-hidden />
      </span>
      <span className="text-lg">
        Vet <span className="text-teal-600">Clin</span>
      </span>
    </Link>
  );
}
