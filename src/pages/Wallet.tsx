import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import BottomNav from "@/components/BottomNav";
import { useUserSession } from "@/hooks/use-user-session";
import { docTitle, getDocuments, isExpired, selectDocument, type UserDoc } from "@/lib/session";

const DocumentCard = ({ doc, onOpen }: { doc: UserDoc; onOpen: () => void }) => {
  const isCnh = doc.document_type === "cnh";
  const expired = isExpired(doc);
  return (
    <button type="button" onClick={onOpen}
      className="relative block w-full text-left overflow-hidden rounded-2xl border border-border shadow-sm px-4 py-5 pl-5 bg-[hsl(190,70%,82%)] active:scale-[0.99] transition-transform">
      <span className="absolute top-0 left-0 w-10 h-10 bg-secondary" style={{ clipPath: "polygon(0 0, 100% 0, 0 100%)" }} />
      <span className="absolute top-1 left-1.5 text-[10px] font-bold text-[hsl(var(--govbr-green))]">{isCnh ? "CNH" : "ID"}</span>
      <svg aria-hidden className="absolute -right-6 -top-6 w-44 h-44 opacity-20 text-[hsl(var(--govbr-blue-dark))]" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="32" /><circle cx="50" cy="50" r="12" />
        {Array.from({ length: 10 }).map((_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <circle key={i} cx={50 + 38 * Math.cos(a)} cy={50 + 38 * Math.sin(a)} r="1.6" fill="currentColor" />;
        })}
      </svg>
      <span className="relative block ml-3">
        <span className="block text-[17px] font-bold text-foreground">{docTitle(doc)}</span>
        <span className="block mt-1 text-[14px] uppercase text-foreground/90 leading-snug pr-16">{doc.full_name || "—"}</span>
        <span className="block mt-3 text-[16px] text-foreground">CPF</span>
        <span className="block text-[14px] text-foreground">{doc.cpf}</span>
        {expired && <span className="mt-2 inline-block rounded-full bg-destructive text-destructive-foreground text-[11px] font-semibold px-2.5 py-0.5">Expirado</span>}
      </span>
    </button>
  );
};

const Wallet = () => {
  const doc = useUserSession();
  const navigate = useNavigate();
  if (!doc) return null;

  // Every document the login opens (RG and/or CNH Náutica), each one on its own card.
  const documents = getDocuments();
  const open = (d: UserDoc) => {
    if (selectDocument(d.id)) navigate("/documento");
  };

  return (
    <div className="min-h-[100dvh] bg-muted/60">
      <div className="mx-auto max-w-md min-h-[100dvh] bg-card flex flex-col pb-24">
        <header className="bg-[hsl(var(--govbr-blue-dark))] text-primary-foreground flex items-center px-4 py-4 relative">
          <button type="button" onClick={() => navigate("/inicio")} aria-label="Voltar" className="absolute left-3">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="flex-1 text-center text-[15px] font-medium">Carteira de documentos</h1>
        </header>

        <main className="flex-1 px-4 pt-4 space-y-4">
          {documents.map((d) => (
            <DocumentCard key={d.id} doc={d} onOpen={() => open(d)} />
          ))}
        </main>

        <div className="px-4 pb-4">
          <button type="button" onClick={() => toast.info("Para adicionar outro documento, entre em contato com o vendedor.")}
            className="w-full rounded-full py-3 bg-primary text-primary-foreground text-sm font-medium">
            Adicionar documento
          </button>
        </div>
      </div>
      <BottomNav active="carteira" />
    </div>
  );
};

export default Wallet;
