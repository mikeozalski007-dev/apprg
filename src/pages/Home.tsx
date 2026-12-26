import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, ChevronRight, Search } from "lucide-react";
import govbrLogo from "@/assets/govbr-logo.png";
import banner from "@/assets/home-banner.webp?inline";
import codigo from "@/assets/home-icons/codigo.png?inline";
import procuracao from "@/assets/home-icons/procuracao.png?inline";
import caixa from "@/assets/home-icons/caixa.png?inline";
import carteira from "@/assets/home-icons/carteira.png?inline";
import assinar from "@/assets/home-icons/assinar.png?inline";
import govinho from "@/assets/home-icons/govinho.png?inline";
import agenda from "@/assets/home-icons/agenda.png?inline";
import consultar from "@/assets/home-icons/consultar.png?inline";
import certidoes from "@/assets/home-icons/certidoes.png?inline";
import qrcode from "@/assets/home-icons/qrcode.png?inline";
import provadevida from "@/assets/home-icons/provadevida.png?inline";
import dados from "@/assets/home-icons/dados.png?inline";
import seguranca from "@/assets/home-icons/seguranca.png?inline";
import privacidade from "@/assets/home-icons/privacidade.png?inline";
import BottomNav from "@/components/BottomNav";
import UserAvatar from "@/components/UserAvatar";
import { useUserSession } from "@/hooks/use-user-session";
import { firstName } from "@/lib/session";

/** Icons are the official artwork, drawn at the size they have on the phone (w x h in px). */
type Service = { label: string; icon: string; w: number; h: number; to?: string; badge?: string };

const SERVICES: Service[] = [
  { label: "Gerar código de acesso", icon: codigo, w: 15.9, h: 18.2 },
  { label: "Procuração eletrônica", icon: procuracao, w: 18.9, h: 15.9, badge: "NOVO" },
  { label: "Caixa Postal", icon: caixa, w: 17.3, h: 12.3 },
  { label: "Carteira de documentos", icon: carteira, w: 17.1, h: 13.2, to: "/carteira" },
  { label: "Assinar documentos digitalmente", icon: assinar, w: 16.4, h: 15.0, to: "/assinar" },
  { label: "Govinho (crianças até 6 anos)", icon: govinho, w: 19.6, h: 15.7 },
  { label: "Agenda gov.br", icon: agenda, w: 17.1, h: 15.9 },
  { label: "Consultar serviços solicitados", icon: consultar, w: 17.3, h: 15.5 },
  { label: "Baixar certidões", icon: certidoes, w: 13.2, h: 15.9 },
  { label: "Login sem senha (QR code)", icon: qrcode, w: 16.9, h: 15.3, to: "/leitor-qr" },
  { label: "Prova de vida", icon: provadevida, w: 20.3, h: 13.7 },
];

const ACCOUNT: Service[] = [
  { label: "Dados pessoais", icon: dados, w: 15.9, h: 19.1, to: "/dados" },
  { label: "Segurança da conta", icon: seguranca, w: 18.7, h: 17.3 },
  { label: "Privacidade", icon: privacidade, w: 15.0, h: 18.2 },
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
        <img src={s.icon} alt="" width={s.w} height={s.h} decoding="sync" className="shrink-0" style={{ width: s.w, height: s.h }} />
        <span className="flex-1 min-w-0 font-bold text-[16.5px] leading-tight text-[#0c326f]">{s.label}</span>
        {s.badge && (
          <span className="rounded-full bg-[#168821] text-white text-[11px] font-medium leading-none px-[9px] py-[6px]">{s.badge}</span>
        )}
        <ChevronRight className="w-[19px] h-[19px] text-primary shrink-0" strokeWidth={2} />
      </>
    );
    const rowClass = "w-full flex items-center gap-[12px] h-[63px] pl-[12px] pr-[10px] text-left";
    return (
      <li key={s.label} className="border-t border-[#e0e0e0]">
        {s.to ? (
          <button type="button" onClick={() => navigate(s.to!)} className={rowClass}>{content}</button>
        ) : (
          <div className={`${rowClass} cursor-default select-none`}>{content}</div>
        )}
      </li>
    );
  };

  const card = (title: string, rows: Service[]) => (
    <section className="bg-white shadow-[0_1px_5px_rgba(0,0,0,0.18)]">
      <h2 className="px-5 pt-[22px] pb-[17px] text-[17.5px] font-bold text-[#636363]">{title}</h2>
      <ul className="mx-2">{rows.map(renderRow)}</ul>
    </section>
  );

  return (
    <div className="min-h-[100dvh] bg-[#f8f8f8] pb-[104px]">
      <header className="bg-white flex items-center justify-between pl-[18px] pr-4 h-[62px]">
        <img src={govbrLogo} alt="gov.br" className="h-[27px] w-auto object-contain" decoding="sync" />
        <div className="flex items-center gap-[22px]">
          <span aria-label="Notificações" className="relative cursor-default">
            <Bell className="w-[22px] h-[22px] text-[#a6a6a6]" fill="currentColor" />
            <span className="absolute -top-[9px] -right-[7px] w-[19px] h-[19px] rounded-full bg-[#168821] text-white text-[11px] font-medium flex items-center justify-center">1</span>
          </span>
          <UserAvatar doc={doc} className="w-[42px] h-[42px]" />
        </div>
      </header>

      {/* Official banner artwork ("SUA CONTA É NÍVEL OURO" and "VER NÍVEL" are part of the picture). */}
      <section className="relative" aria-label={`Olá${name ? `, ${name}` : ""}. Sua conta é nível ouro.`}>
        <img src={banner} alt="" width={884} height={306} decoding="sync" className="block w-full h-auto select-none" draggable={false} />
        <p className="absolute left-[4.1%] top-[10.5%] max-w-[58%] truncate text-white font-semibold leading-[1.15]"
          style={{ fontSize: "min(4.9vw, 21px)" }}>
          Olá{name ? "," : "!"} {name}
        </p>
      </section>

      <div className="px-[15px] pt-[29px]">
        <label className="flex items-center h-[53px] rounded-lg border border-[#c9c9c9] bg-white pl-[19px] pr-[20px] shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" enterKeyHint="search"
            placeholder="Encontre serviços públicos no gov.br" aria-label="Buscar serviços"
            className="flex-1 min-w-0 bg-transparent italic font-medium text-[16px] text-[#333] placeholder:text-[#333] focus:outline-none appearance-none" />
          <Search className="w-[21px] h-[21px] text-[#0c326f] shrink-0" strokeWidth={2.6} />
        </label>
      </div>

      <main className="px-3 pt-6 space-y-6">
        {services.length > 0 && card("Serviços", services)}
        {account.length > 0 && card("Minha conta", account)}
        {services.length === 0 && account.length === 0 && (
          <p className="text-center text-sm text-muted-foreground py-10">Nenhum serviço encontrado para “{query}”.</p>
        )}
      </main>
      <BottomNav active="inicio" />
    </div>
  );
};

export default Home;
