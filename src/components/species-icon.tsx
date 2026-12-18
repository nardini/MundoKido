import { Bird, Cat, Dog, PawPrint, Rabbit, Turtle } from "lucide-react";
import type { Species } from "@/generated/prisma/enums";
import { SPECIES_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

const ICONS: Record<Species, typeof Dog> = {
  CAO: Dog,
  GATO: Cat,
  AVE: Bird,
  ROEDOR: Rabbit,
  REPTIL: Turtle,
  OUTRO: PawPrint,
};

/** Ícone da espécie, com o nome para leitores de tela e ao passar o mouse. */
export function SpeciesIcon({ species, className }: { species: Species; className?: string }) {
  const Icon = ICONS[species];
  return (
    <span title={SPECIES_LABELS[species]} className="inline-flex shrink-0">
      <Icon className={cn("size-4", className)} aria-hidden />
      <span className="sr-only">{SPECIES_LABELS[species]}</span>
    </span>
  );
}
