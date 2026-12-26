import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { formatCPF, cleanCPF } from "@/lib/cpf-utils";
import { supabase } from "@/integrations/supabase/client";
import { Contrast, Ear } from "lucide-react";
import govbrLogo from "@/assets/govbr-logo.png";
import iconCard from "@/assets/icon-card.png";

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

  const resetToCpf = () => { setStep("cpf"); setPassword(""); setError(""); };

  return (
    <div className="min-h-[100dvh] bg-[#fafafa] text-[#333] flex flex-col">
      <header className="bg-white shadow-[0_2px_5px_rgba(0,0,0,0.18)] flex items-center justify-between px-4 py-3 shrink-0">
        <img src={govbrLogo} alt="gov.br" width={96} height={31} className="h-[31px] w-auto" decoding="async" />
        <div className="flex items-center gap-5 text-primary">
          <Contrast className="w-[18px] h-[18px]" aria-hidden />
          <Ear className="w-[18px] h-[18px]" aria-hidden />
        </div>
      </header>

      <main className="flex-1 flex justify-center px-[11%] pt-7 pb-10">
        <div className="w-full max-w-[440px] self-start bg-white rounded shadow-[0_1px_8px_rgba(0,0,0,0.22)] px-4 pt-5 pb-6">
          <h1 className="text-[16px] font-semibold text-[#333]">Identifique-se no gov.br com:</h1>

          {step === "cpf" ? (
            <>
              <div className="flex items-center gap-3 mt-8">
                <img src={iconCard} alt="" width={26} height={24} className="w-[26px] h-6 object-contain" decoding="async" />
                <span className="text-[14px] text-[#333]">Número do CPF</span>
              </div>
              <p className="mt-4 text-[11px] leading-snug text-[#333]">
                Digite seu CPF para <strong>criar</strong> ou <strong>acessar</strong> sua conta gov.br
              </p>
              <form onSubmit={handleCpfSubmit} noValidate>
                <label htmlFor="cpf" className="block mt-4 text-[14px] font-bold text-[#333]">CPF</label>
                <input id="cpf" name="cpf" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
                  className="govbr-sso-input mt-1.5" placeholder="Digite seu CPF"
                  value={formatCPF(cpf)} onChange={(e) => setCpf(e.target.value)} maxLength={14} />
                {error && <p role="alert" className="text-[13px] text-destructive mt-2">{error}</p>}
                <button type="submit"
                  className="mt-5 w-full h-11 rounded-full bg-primary text-primary-foreground text-[14px] font-bold active:scale-[0.98] transition-transform">
                  Continuar
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="mt-8 text-[14px] text-[#333]">Digite sua senha</p>
              <p className="mt-2 text-[12px] text-[#333]">CPF: <strong>{formatCPF(cpf)}</strong></p>
              <form onSubmit={handleLogin} noValidate>
                <label htmlFor="senha" className="block mt-4 text-[14px] font-bold text-[#333]">Senha (6 dígitos)</label>
                <input id="senha" name="senha" type="tel" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
                  className="govbr-sso-input mt-1.5" placeholder="••••••" value={password}
                  onChange={(e) => setPassword(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6}
                  style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} />
                {error && <p role="alert" className="text-[13px] text-destructive mt-2">{error}</p>}
                <button type="submit" disabled={loading || password.length < 6}
                  className="mt-5 w-full h-11 rounded-full bg-primary text-primary-foreground text-[14px] font-bold active:scale-[0.98] transition-transform disabled:opacity-60">
                  {loading ? "Entrando..." : "Entrar"}
                </button>
              </form>
              <button type="button" onClick={resetToCpf} className="mt-4 text-[13px] text-primary">Voltar</button>
            </>
          )}

          <p className="mt-6 pb-1.5 text-[13px] font-medium text-[#333] border-b-2 border-[#333]">Outras opções de identificação:</p>
          <ul className="mt-4 space-y-5 text-[14px] text-[#444] cursor-default select-none">
            <li className="flex items-center gap-2.5 text-[#168821]">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                <rect x="2.5" y="3.5" width="15" height="17" rx="3.5" fill="#168821" />
                <circle cx="16.5" cy="14.5" r="5.5" fill="#fff" stroke="#168821" strokeWidth="1.6" />
                <text x="16.5" y="17.6" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#168821" fontFamily="Arial, sans-serif">$</text>
                <circle cx="8" cy="10" r="2" fill="#fff" />
                <path d="M4.8 16.5c.3-2 1.6-3 3.2-3s2.9 1 3.2 3z" fill="#fff" />
              </svg>
              <span className="whitespace-nowrap">Login com seu banco</span>
              <span className="bg-[#168821] text-white text-[6px] font-bold tracking-wide px-1 py-[3px] leading-none whitespace-nowrap shrink-0">SUA CONTA SERÁ PRATA</span>
            </li>
            <li className="flex items-center gap-3">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                <path d="M3 5.5C3 4.1 4.1 3 5.5 3h8C14.9 3 16 4.1 16 5.5V12l-6.5 1.5L3 12z" fill="#1351b4" />
                <circle cx="9.5" cy="8" r="2.3" fill="#fff" />
                <path d="M5.8 13c.5-2 2-3 3.7-3s3.2 1 3.7 3z" fill="#fff" />
                <rect x="10" y="12" width="12" height="9" rx="2.5" fill="#1351b4" stroke="#fff" strokeWidth="1.4" />
                <rect x="14" y="14.5" width="4" height="4" rx=".8" fill="#fff" />
              </svg>
              <span>Seu aplicativo gov.br</span>
            </li>
            <li className="flex items-center gap-3">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                <rect x="8" y="3" width="8" height="7" rx="1.5" fill="#1351b4" />
                <rect x="9.6" y="4.4" width="1.6" height="1.6" fill="#fff" />
                <rect x="12.8" y="4.4" width="1.6" height="1.6" fill="#fff" />
                <rect x="7" y="9.5" width="10" height="11" rx="3" fill="#1351b4" />
                <circle cx="12" cy="14" r="1.2" fill="#fff" />
              </svg>
              <span>Seu certificado digital</span>
            </li>
            <li className="flex items-center gap-3">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                <path d="M7 19a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 8.6 4.7 4.7 0 0 1 17.5 19z" fill="#1351b4" />
                <rect x="9.6" y="12.6" width="5.6" height="4.6" rx="1" fill="#fff" />
                <path d="M10.7 12.6v-1a1.7 1.7 0 0 1 3.4 0v1" fill="none" stroke="#fff" strokeWidth="1.2" />
              </svg>
              <span>Seu certificado digital em nuvem</span>
            </li>
          </ul>

          <div className="mt-12 flex flex-col items-center gap-4 text-[13px] text-primary cursor-default select-none">
            <span className="flex items-center gap-2.5">
              <span className="w-[18px] h-[18px] rounded-full bg-primary text-white text-[12px] font-bold flex items-center justify-center">?</span>
              Está com dúvidas e precisa de ajuda?
            </span>
            <span>Termo de Uso e Aviso de Privacidade</span>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
