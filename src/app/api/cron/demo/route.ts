import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { refreshDemoClinic } from "@/lib/demo-data";

/**
 * Rotina diária da Vercel (vercel.json > crons): mantém a clínica de demonstração atualizada.
 * Se CRON_SECRET estiver definido, só aceita chamadas com esse segredo (a Vercel envia sozinha).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (process.env.DEMO_LOGIN === "false") return NextResponse.json({ skipped: true });
  const result = await refreshDemoClinic(db);
  return NextResponse.json(result);
}
