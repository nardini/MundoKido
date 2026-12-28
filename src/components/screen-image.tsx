import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Print de uma tela do sistema, no mesmo tema do site: public/telas/<name>.webp e <name>-escuro.webp.
 * As duas versões ficam na página e o CSS mostra uma só. Com carregamento "lazy", o navegador não baixa a escondida.
 */
export function ScreenImage({ name, alt, main = false, className }: { name: string; alt: string; main?: boolean; className?: string }) {
  const common = { width: 1400, height: 1000, loading: "lazy", fetchPriority: main ? "high" : "auto" } as const;
  return (
    <>
      <Image {...common} alt={alt} src={`/telas/${name}.webp`} className={cn(className, "dark:hidden")} />
      <Image {...common} alt={alt} src={`/telas/${name}-escuro.webp`} className={cn(className, "hidden dark:block")} />
    </>
  );
}
