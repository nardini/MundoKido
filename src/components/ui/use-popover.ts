"use client";

import { useEffect, useRef, useState } from "react";

/** Estado comum de um painel suspenso: fecha ao clicar fora e abre para cima se faltar espaço embaixo. */
export function usePopover<T extends HTMLElement>(panelHeight = 320) {
  const [open, setOpenState] = useState(false);
  const [placement, setPlacement] = useState<"top" | "bottom">("bottom");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<T>(null);

  function setOpen(next: boolean) {
    if (next && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      setPlacement(below < panelHeight && rect.top > below ? "top" : "bottom");
    }
    setOpenState(next);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenState(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  return { open, setOpen, rootRef, triggerRef, placement };
}
