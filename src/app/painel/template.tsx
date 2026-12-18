/** Recriado a cada navegação: dá uma entrada suave ao conteúdo da página. */
export default function PanelTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-fade-in">{children}</div>;
}
