import { useNavigate } from "react-router-dom";
import { ClipboardList, House, Menu, QrCode, Wallet } from "lucide-react";

export type NavKey = "inicio" | "dados" | "qr" | "carteira" | "menu";

const items: { key: NavKey; label: string; icon: typeof House; to: string }[] = [
  { key: "inicio", label: "Início", icon: House, to: "/inicio" },
  { key: "dados", label: "Dados", icon: ClipboardList, to: "/dados" },
  { key: "qr", label: "QR Code", icon: QrCode, to: "/documento?aba=qrcode" },
  { key: "carteira", label: "Carteira", icon: Wallet, to: "/carteira" },
  { key: "menu", label: "Menu", icon: Menu, to: "/menu" },
];

const BottomNav = ({ active }: { active: NavKey }) => {
  const navigate = useNavigate();
  return (
    <nav aria-label="Navegação principal"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-card border-t border-border z-30"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="flex items-end justify-around px-1 pt-2 pb-2">
        {items.map(({ key, label, icon: Icon, to }) => {
          const isActive = active === key;
          if (key === "qr") {
            return (
              <li key={key} className="flex flex-col items-center -mt-6">
                <button type="button" onClick={() => navigate(to)} aria-label={label}
                  className="w-[52px] h-[52px] rounded-full bg-accent text-accent-foreground flex items-center justify-center shadow-md active:scale-95 transition-transform">
                  <Icon className="w-6 h-6" />
                </button>
                <span className="text-[12px] text-muted-foreground mt-1">{label}</span>
              </li>
            );
          }
          return (
            <li key={key}>
              <button type="button" onClick={() => navigate(to)} aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[12px] ${isActive ? "text-primary font-medium" : "text-muted-foreground"}`}>
                <Icon className="w-5 h-5" fill={isActive && key === "inicio" ? "currentColor" : "none"} />
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default BottomNav;
