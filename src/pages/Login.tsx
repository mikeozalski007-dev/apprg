import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { formatCPF, cleanCPF } from "@/lib/cpf-utils";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft } from "lucide-react";
import govbrLogo from "@/assets/govbr-logo.png";
import iconCard from "@/assets/icon-card.png";
import loginBottomImg from "@/assets/login-bottom-section.png";

const Login = () => {
  const [step, setStep] = useState<"cpf" | "password">("cpf");
  const [cpf, setCpf] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleCpfSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanCPF(cpf);
    if (cleaned.length !== 11) {
      setError("CPF inválido. Digite os 11 dígitos.");
      return;
    }
    setError("");
    setStep("password");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await supabase.functions.invoke("rg-login", {
        body: { cpf: cleanCPF(cpf), password },
      });
      const data = response.data;
      const fnError = response.error;
      if (fnError) {
        let msg = "CPF ou senha inválidos";
        try {
          if (typeof fnError === 'object' && fnError.message) msg = fnError.message;
          // Check for rate limit in context
          if (typeof fnError === 'object' && fnError.context) {
            try {
              const ctx = JSON.parse(fnError.context);
              if (ctx.message) msg = ctx.message;
            } catch {}
          }
        } catch {}
        setError(msg); setLoading(false); return;
      }
      if (!data || !data.success) {
        const msg = data?.message || "CPF ou senha inválidos";
        setError(msg.includes("expirado") || msg.includes("expired") ? "Seu documento expirou. Entre em contato para renovação." : msg);
        setLoading(false); return;
      }
      
      // Store session and always refresh crop settings cache
      localStorage.setItem("rg_session", JSON.stringify(data.document));
      if (data.crop_settings) {
        localStorage.setItem("rg_crop_settings", JSON.stringify(data.crop_settings));
      } else {
        localStorage.removeItem("rg_crop_settings");
      }

      // Flag processing only when needed
      const doc = data.document;
      if (doc.original_pdf_url && (!doc.front_image_url || !doc.back_image_url || !doc.qr_code_image_url)) {
        localStorage.setItem("rg_needs_processing", "true");
      } else {
        localStorage.removeItem("rg_needs_processing");
      }
      
      navigate("/inicio", { replace: true });
    } catch { setError("Erro de conexão. Tente novamente."); }
    finally { setLoading(false); }
  };

  return (
    <div className="h-[100dvh] bg-background flex flex-col overflow-hidden">
      <div className="bg-[hsl(214,83%,25%)] text-primary-foreground flex items-center px-4 py-3.5 shrink-0">
        <button onClick={() => navigate("/")} className="mr-3"><ArrowLeft className="w-5 h-5" /></button>
        <span className="font-bold text-base tracking-wide">ENTRAR COM GOV.BR</span>
      </div>

      {step === "cpf" ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-5 pt-6 pb-3 shrink-0">
            <img src={govbrLogo} alt="gov.br" className="h-8 object-contain" loading="eager" decoding="async" />
          </div>
          <div className="flex-1 flex flex-col px-5 pb-4 min-h-0">
            <div className="bg-card rounded-t-xl shadow-sm border border-border border-b-0 p-4 shrink-0">
              <h2 className="text-base font-semibold text-foreground mb-3">
                Identifique-se no gov.br com:
              </h2>
              <div className="flex items-center gap-2.5 mb-1">
                <img src={iconCard} alt="" className="w-6 h-4 object-contain" loading="eager" decoding="async" />
                <span className="font-semibold text-foreground text-sm">Número do CPF</span>
              </div>
              <p className="text-[12px] text-muted-foreground mb-4">
                Digite seu CPF para criar ou acessar sua conta gov.br
              </p>
              <form onSubmit={handleCpfSubmit}>
                <label className="text-sm font-normal text-foreground">CPF</label>
                <input type="text" inputMode="numeric"
                  className="w-full border border-border rounded-lg px-3.5 py-2.5 text-base bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring mt-1.5 mb-3"
                  placeholder="Digite seu CPF" value={formatCPF(cpf)}
                  onChange={(e) => setCpf(e.target.value)} maxLength={14} />
                {error && <p className="text-destructive text-sm mb-2">{error}</p>}
                <button type="submit" className="w-full rounded-full py-2.5 font-semibold text-[15px] text-primary-foreground transition-all hover:opacity-90 active:scale-[0.98] bg-primary">
                  Continuar
                </button>
              </form>
              <div className="border-t border-border mt-4 -mx-4"></div>
            </div>
            <div className="shrink-0 overflow-hidden rounded-b-xl border border-border border-t-0">
              <img src={loginBottomImg} alt="" className="w-full h-auto block object-cover" loading="eager" decoding="async" fetchPriority="high" />
            </div>
            <div className="text-center pt-3 shrink-0">
              <a href="#" className="text-primary underline text-sm">Ficou com dúvidas?</a>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 px-5 py-5">
          <button type="button" onClick={() => { setStep("cpf"); setPassword(""); setError(""); }}
            className="flex items-center gap-1 text-primary text-sm mb-4">
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>
          <div className="bg-card rounded-lg shadow-sm border border-border p-5">
            <h2 className="text-base font-semibold text-foreground mb-1">Digite sua senha</h2>
            <p className="text-[13px] text-muted-foreground mb-4">CPF: {formatCPF(cpf)}</p>
            <form onSubmit={handleLogin}>
              <label className="text-sm font-bold text-foreground">Senha (6 dígitos)</label>
              <input type="tel" inputMode="numeric" pattern="[0-9]*"
                className="w-full border border-border rounded-lg px-3.5 py-3 text-base bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring mt-1.5 mb-4"
                placeholder="••••••" value={password}
                onChange={(e) => setPassword(e.target.value.replace(/\D/g, '').slice(0, 6))} maxLength={6}
                autoComplete="off"
                style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties} />
              {error && <p className="text-destructive text-sm mb-3">{error}</p>}
              <button type="submit" className="w-full rounded-full py-3 font-semibold text-[15px] text-primary-foreground transition-all hover:opacity-90 active:scale-[0.98] bg-primary"
                disabled={loading || password.length < 6}>
                {loading ? "Entrando..." : "Entrar"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
