import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Checagem otimista: sem cookie de sessão, nem tenta abrir o painel ou o portal do tutor.
// A verificação de verdade (sessão válida, perfil, usuário ativo) acontece no servidor, em requireUser().
export function proxy(request: NextRequest) {
  // O convite do portal do tutor é aberto antes de existir uma conta.
  if (request.nextUrl.pathname.startsWith("/portal/convite/")) return NextResponse.next();
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/painel/:path*", "/portal/:path*"],
};
