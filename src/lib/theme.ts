/** Chave do localStorage com a escolha do usuário ("escuro" ou "claro"). Sem escolha, segue o sistema. */
export const THEME_KEY = "vetclin-tema";

/**
 * Script inline do <head> que aplica o tema antes da primeira pintura, para a tela não piscar clara.
 * Documentos para imprimir (/imprimir) ficam sempre claros, como o papel.
 */
export const THEME_SCRIPT = `(function(){try{
if(location.pathname.indexOf("/imprimir")===0)return;
var t=localStorage.getItem("${THEME_KEY}");
var dark=t?t==="escuro":window.matchMedia("(prefers-color-scheme: dark)").matches;
if(dark)document.documentElement.classList.add("dark");
}catch(e){}})();`;
