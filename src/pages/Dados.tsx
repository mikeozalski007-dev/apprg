import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import UserAvatar from "@/components/UserAvatar";
import { useUserSession } from "@/hooks/use-user-session";
import { formatCPF } from "@/lib/cpf-utils";
import { docTitle } from "@/lib/session";

const fmt = (iso: string, withTime = false) =>
  new Date(iso).toLocaleString("pt-BR", withTime
    ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "2-digit", year: "numeric" });

const Dados = () => {
  const doc = useUserSession();
  const navigate = useNavigate();
  if (!doc) return null;

  const rows: [string, string][] = [
    ["Nome", doc.full_name || "—"],
    ["CPF", formatCPF(doc.cpf)],
    ["Documento", docTitle(doc)],
    ["Válido até", fmt(doc.expires_at)],
    ["Atualizado em", fmt(doc.updated_at, true)],
  ];

  return (
    <div className="min-h-screen bg-muted/60">
      <div className="mx-auto max-w-md min-h-screen bg-card flex flex-col pb-24">
        <header className="bg-[hsl(var(--govbr-blue-dark))] text-primary-foreground flex items-center px-4 py-4 relative">
          <button type="button" onClick={() => navigate("/inicio")} aria-label="Voltar" className="absolute left-3">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="flex-1 text-center text-[15px] font-medium">Dados pessoais</h1>
        </header>
        <main className="px-4 pt-6">
          <div className="flex flex-col items-center gap-2 mb-6">
            <UserAvatar doc={doc} className="w-24 h-24" />
            <p className="text-xs text-muted-foreground">Toque na foto para alterar</p>
          </div>
          <dl className="divide-y divide-border rounded-lg border border-border">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-semibold text-foreground text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </main>
      </div>
      <BottomNav active="dados" />
    </div>
  );
};

export default Dados;
