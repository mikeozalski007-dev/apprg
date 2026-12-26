import { useNavigate } from "react-router-dom";
import walletIcon from "@/assets/home-icons/carteira.png?inline";

export type NavKey = "inicio" | "dados" | "qr" | "carteira" | "menu";

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden>
    <path d="M12 3.2 2.6 11.6a.6.6 0 0 0 .4 1.05H5V20a.8.8 0 0 0 .8.8h4.1V15h4.2v5.8h4.1A.8.8 0 0 0 19 20v-7.35h2a.6.6 0 0 0 .4-1.05L12 3.2Z" />
  </svg>
);

const DataIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" aria-hidden>
    <path fill="currentColor" d="M9 2.5h6a1 1 0 0 1 1 1V4h1.2A1.8 1.8 0 0 1 19 5.8v14.4a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 20.2V5.8A1.8 1.8 0 0 1 6.8 4H8v-.5a1 1 0 0 1 1-1Z" />
    <g stroke="#fff" strokeWidth="1.7" strokeLinecap="round">
      <path d="M9.6 5h4.8M8.2 10.4h.1M11 10.4h4.8M8.2 14h.1M11 14h4.8M8.2 17.6h.1M11 17.6h4.8" />
    </g>
  </svg>
);

const WalletIcon = () => (
  <span aria-hidden className="block w-[24px] h-[19px] bg-current"
    style={{ WebkitMask: `url(${walletIcon}) center / contain no-repeat`, mask: `url(${walletIcon}) center / contain no-repeat` }} />
);

const MenuIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

const QrIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[26px] h-[26px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
    <rect x="4" y="4" width="6.2" height="6.2" rx="1.2" /><rect x="13.8" y="4" width="6.2" height="6.2" rx="1.2" /><rect x="4" y="13.8" width="6.2" height="6.2" rx="1.2" />
    <path d="M14 14h1.6v1.6H14zM18.4 14H20v1.6h-1.6zM16.2 16.2h1.6v1.6h-1.6zM14 18.4h1.6V20H14zM18.4 18.4H20V20h-1.6z" fill="currentColor" stroke="none" />
  </svg>
);

const items: { key: NavKey; label: string; icon: () => JSX.Element; to: string }[] = [
  { key: "inicio", label: "Início", icon: HomeIcon, to: "/inicio" },
  { key: "dados", label: "Dados", icon: DataIcon, to: "/dados" },
  { key: "qr", label: "QR Code", icon: QrIcon, to: "/leitor-qr" },
  { key: "carteira", label: "Carteira", icon: WalletIcon, to: "/carteira" },
  { key: "menu", label: "Menu", icon: MenuIcon, to: "/menu" },
];

const BottomNav = ({ active }: { active: NavKey }) => {
  const navigate = useNavigate();
  return (
    <nav aria-label="Navegação principal"
      className="fixed bottom-0 inset-x-app bg-white z-30 shadow-[0_-1px_6px_rgba(0,0,0,0.12)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="grid grid-cols-5 items-end h-[72px] pb-[9px]">
        {items.map(({ key, label, icon: Icon, to }) => {
          const isActive = active === key;
          if (key === "qr") {
            return (
              <li key={key} className="flex flex-col items-center">
                <button type="button" onClick={() => navigate(to)} aria-label={label}
                  className="w-[46px] h-[46px] rounded-full bg-[#168821] text-white flex items-center justify-center active:scale-95 transition-transform">
                  <Icon />
                </button>
                <span className="text-[13px] leading-none text-[#9b9b9b] mt-[5px]">{label}</span>
              </li>
            );
          }
          return (
            <li key={key} className="flex justify-center">
              <button type="button" onClick={() => navigate(to)} aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-end gap-[5px] h-[46px] px-2 text-[13px] leading-none ${isActive ? "text-primary" : "text-[#9b9b9b]"}`}>
                <Icon />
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
