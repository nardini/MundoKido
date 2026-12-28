import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { isPreview } from "@/lib/database-url";
import { THEME_SCRIPT } from "@/lib/theme";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Vet Clin", template: "%s · Vet Clin" },
  description: "Sistema de gestão para clínicas veterinárias: agenda, prontuário, estoque e equipe em um só lugar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: o THEME_SCRIPT pode adicionar a classe "dark" antes do React carregar.
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {isPreview() && (
          <p className="pointer-events-none fixed right-2 bottom-2 z-50 rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-amber-950 shadow print:hidden">
            Ambiente de teste
          </p>
        )}
      </body>
    </html>
  );
}
