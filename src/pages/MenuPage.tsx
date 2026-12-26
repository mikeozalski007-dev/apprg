import { useNavigate } from "react-router-dom";
import { ChevronRight, ClipboardList, LogOut, Wallet } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import UserAvatar from "@/components/UserAvatar";
import { useUserSession } from "@/hooks/use-user-session";
import { firstName, logout } from "@/lib/session";

const MenuPage = () => {
  const doc = useUserSession();
  const navigate = useNavigate();
  if (!doc) return null;

  const items = [
    { label: "Carteira de documentos", icon: Wallet, to: "/carteira" },
    { label: "Dados pessoais", icon: ClipboardList, to: "/dados" },
  ];

  return (
    <div className="min-h-[100dvh] bg-muted/60">
      <div className="mx-auto max-w-md min-h-[100dvh] bg-card flex flex-col pb-24">
        <header className="bg-[hsl(var(--govbr-blue-dark))] text-primary-foreground px-4 py-4 text-center text-[15px] font-medium">Menu</header>
        <main className="px-4 pt-5">
          <div className="flex items-center gap-3 mb-5">
            <UserAvatar doc={doc} className="w-14 h-14" />
            <div className="min-w-0">
              <p className="font-bold text-foreground">Olá{firstName(doc.full_name) ? `, ${firstName(doc.full_name)}` : "!"}</p>
              <p className="text-xs text-muted-foreground truncate">{doc.full_name}</p>
            </div>
          </div>
          <ul className="border-y border-border divide-y divide-border">
            {items.map(({ label, icon: Icon, to }) => (
              <li key={label}>
                <button type="button" onClick={() => navigate(to)} className="w-full flex items-center gap-4 py-4 text-left">
                  <Icon className="w-6 h-6 text-[hsl(var(--govbr-blue-dark))]" />
                  <span className="flex-1 font-bold text-[15px] text-[hsl(var(--govbr-blue-dark))]">{label}</span>
                  <ChevronRight className="w-5 h-5 text-primary" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => { logout(); navigate("/", { replace: true }); }}
            className="mt-6 w-full rounded-full py-3 border border-primary text-primary font-semibold text-sm flex items-center justify-center gap-2">
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </main>
      </div>
      <BottomNav active="menu" />
    </div>
  );
};

export default MenuPage;
