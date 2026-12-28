import { cookies } from "next/headers";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/lib/session";
import { signOut } from "../(auth)/actions";
import { Sidebar } from "./sidebar";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "recolhido";

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <Sidebar
        initialCollapsed={collapsed}
        role={user.role}
        clinicName={user.clinicName ?? "Administração do sistema"}
        userName={user.name}
        roleLabel={ROLE_LABELS[user.role]}
        signOut={signOut}
      />
      <main className="min-w-0 flex-1 p-6 md:p-10 print:p-0">{children}</main>
    </div>
  );
}
