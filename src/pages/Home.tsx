import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Baby, Bell, CalendarDays, ChevronRight, ClipboardList, Eye, FileDown, FileSearch, FileSignature,
  Handshake, Lock, Mail, QrCode, Search, ShieldCheck, SquareUser, Wallet, UserCog,
} from "lucide-react";
import govbrLogo from "@/assets/govbr-logo.png";
import bannerPeople from "@/assets/banner-people.webp";
import BottomNav from "@/components/BottomNav";
import UserAvatar from "@/components/UserAvatar";
import { useUserSession } from "@/hooks/use-user-session";
import { firstName } from "@/lib/session";

type Service = { label: string; icon: typeof Wallet; to?: string; badge?: string };

const SERVICES: Service[] = [
  { label: "Gerar código de acesso", icon: ShieldCheck },
  { label: "Procuração eletrônica", icon: Handshake, badge: "NOVO" },
  { label: "Caixa Postal", icon: Mail },
  { label: "Carteira de documentos", icon: Wallet, to: "/carteira" },
  { label: "Assinar documentos digitalmente", icon: FileSignature, to: "/assinar" },
  { label: "Govinho (crianças até 6 anos)", icon: Baby },
  { label: "Agenda gov.br", icon: CalendarDays },
  { label: "Consultar serviços solicitados", icon: FileSearch },
  { label: "Baixar certidões", icon: FileDown },
  { label: "Login sem senha (QR code)", icon: QrCode, to: "/leitor-qr" },
  { label: "Prova de vida", icon: SquareUser },
];

const ACCOUNT: Service[] = [
  { label: "Dados pessoais", icon: ClipboardList, to: "/dados" },
  { label: "Segurança da conta", icon: UserCog },
  { label: "Privacidade", icon: Lock },
];

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const Home = () => {
  const doc = useUserSession();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const q = normalize(query.trim());
  const services = useMemo(() => SERVICES.filter((s) => !q || normalize(s.label).includes(q)), [q]);
  const account = useMemo(() => ACCOUNT.filter((s) => !q || normalize(s.label).includes(q)), [q]);

  if (!doc) return null;
  const name = firstName(doc.full_name);

  const renderRow = (s: Service) => {
    const content = (
      <>
        <s.icon className="w-6 h-6 text-[hsl(var(--govbr-blue-dark))] shrink-0" />
        <span className="flex-1 font-bold text-[15px] leading-tight text-[hsl(var(--govbr-blue-dark))]">{s.label}</span>
        {s.badge && (
          <span className="rounded-full bg-accent text-accent-foreground text-[11px] font-semibold px-3 py-1">{s.badge}</span>
        )}
        <ChevronRight className="w-5 h-5 text-primary shrink-0" />
      </>
    );
    return (
      <li key={s.label} className="border-b border-border last:border-b-0">
        {s.to ? (
          <button type="button" onClick={() => navigate(s.to!)} className="w-full flex items-center gap-4 py-4 text-left">{content}</button>
        ) : (
          <div className="w-full flex items-center gap-4 py-4 cursor-default select-none">{content}</div>
        )}
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-muted/60">
      <div className="mx-auto max-w-md min-h-screen bg-[hsl(210,20%,96%)] pb-28">
        <header className="bg-card flex items-center justify-between px-4 py-3">
          <img src={govbrLogo} alt="gov.br" className="h-8 object-contain" />
          <div className="flex items-center gap-4">
            <span aria-label="Notificações" className="relative cursor-default">
              <Bell className="w-6 h-6 text-muted-foreground" fill="currentColor" />
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-accent text-accent-foreground text-[10px] font-bold flex items-center justify-center">1</span>
            </span>
            <UserAvatar doc={doc} />
          </div>
        </header>

        <section className="relative overflow-hidden text-white h-[158px]"
          style={{ background: "linear-gradient(100deg, hsl(222 85% 22%) 0%, hsl(218 90% 32%) 55%, hsl(212 95% 42%) 100%)" }}>
          <img src={bannerPeople} alt="" aria-hidden
            className="absolute -right-3 bottom-0 h-full w-auto max-w-none pointer-events-none"
            style={{ mixBlendMode: "multiply", filter: "grayscale(1) contrast(1.1) brightness(1.55)" }} />
          <div className="relative px-4 pt-4">
            <p className="text-[22px] font-semibold leading-tight">Olá{name ? "," : "!"} {name}</p>
            <p className="mt-3 text-[15px] font-semibold tracking-[0.12em]">SUA CONTA É NÍVEL <span className="font-extrabold">OURO</span></p>
            <div className="mt-3 flex gap-1.5 w-[88%]">
              {[0, 1, 2].map((i) => (
                <span key={i} className="flex-1 h-[5px] bg-secondary" style={{ transform: "skewX(-20deg)" }} />
              ))}
            </div>
          </div>
          <span className="absolute right-3 bottom-3 bg-card text-primary rounded-full px-4 py-2 flex items-center gap-2 text-[12px] font-bold tracking-[0.12em] shadow cursor-default select-none">
            <Eye className="w-4 h-4" /> VER NÍVEL
          </span>
        </section>

        <div className="px-4 pt-5">
          <label className="flex items-center rounded-lg border border-border bg-card px-3 py-3 shadow-sm">
            <input value={query} onChange={(e) => setQuery(e.target.value)} type="search"
              placeholder="Encontre serviços públicos no gov.br" aria-label="Buscar serviços"
              className="flex-1 bg-transparent italic text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none min-w-0" />
            <Search className="w-5 h-5 text-primary shrink-0" />
          </label>
        </div>

        <main className="px-3 pt-5 space-y-4">
          {services.length > 0 && (
            <section className="bg-card rounded shadow-sm">
              <h2 className="px-4 pt-4 pb-3 text-[17px] font-semibold text-muted-foreground border-b border-border">Serviços</h2>
              <ul className="px-4">{services.map(renderRow)}</ul>
            </section>
          )}
          {account.length > 0 && (
            <section className="bg-card rounded shadow-sm">
              <h2 className="px-4 pt-4 pb-3 text-[17px] font-semibold text-muted-foreground border-b border-border">Minha conta</h2>
              <ul className="px-4">{account.map(renderRow)}</ul>
            </section>
          )}
          {services.length === 0 && account.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-10">Nenhum serviço encontrado para “{query}”.</p>
          )}
        </main>
      </div>
      <BottomNav active="inicio" />
    </div>
  );
};

export default Home;
