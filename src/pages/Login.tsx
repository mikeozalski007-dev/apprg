import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { formatCPF, cleanCPF } from "@/lib/cpf-utils";
import { supabase } from "@/integrations/supabase/client";
import { Contrast, Ear, Eye, EyeOff } from "lucide-react";
import { setFaceToken, clearFaceToken } from "@/lib/session";
import govbrLogo from "@/assets/govbr-logo.png";
import iconCard from "@/assets/icon-card.png";
import iconBank from "@/assets/login-icons/banco.png?inline";
import iconApp from "@/assets/login-icons/app.png?inline";
import iconToken from "@/assets/login-icons/certificado.png?inline";
import iconCloud from "@/assets/login-icons/nuvem.png?inline";

const Login = () => {
  const [step, setStep] = useState<"cpf" | "password">("cpf");
  const [cpf, setCpf] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
      
      // First access after the login was generated: confirm the face before opening the app.
      if (data.face_required && data.face_token) {
        setFaceToken(data.face_token);
        navigate("/reconhecimento-facial", { replace: true });
      } else {
        clearFaceToken();
        navigate("/inicio", { replace: true });
      }
    } catch { setError("Erro de conexão. Tente novamente."); }
    finally { setLoading(false); }
  };

  const resetToCpf = () => { setStep("cpf"); setPassword(""); setError(""); setShowPassword(false); };

  const header = (
    <header className="bg-white shadow-[0_2px_5px_rgba(0,0,0,0.18)] flex items-center justify-between px-4 py-3 shrink-0">
      <img src={govbrLogo} alt="gov.br" width={96} height={31} className="h-[31px] w-auto" decoding="async" />
      <div className="flex items-center gap-5 text-primary">
        <Contrast className="w-[18px] h-[18px]" aria-hidden />
        <Ear className="w-[18px] h-[18px]" aria-hidden />
      </div>
    </header>
  );

  if (step === "password") {
    return (
      <div className="min-h-[100dvh] bg-[#fafafa] text-[#333] flex flex-col font-raleway">
        {header}
        <main className="flex-1 flex flex-col items-center px-[11%] pt-7 pb-10">
          <div className="w-full max-w-[440px] bg-white rounded shadow-[0_1px_8px_rgba(0,0,0,0.22)] px-3 pt-5 pb-6">
            <h1 className="text-[16px] font-semibold text-[#333]">Digite sua senha</h1>
            <p className="mt-6 text-[14px] text-[#333]">CPF</p>
            <p className="mt-2 text-[14px] font-bold text-[#333]">{formatCPF(cpf)}</p>
            <form onSubmit={handleLogin} noValidate>
              <label htmlFor="senha" className="block mt-6 text-[14px] text-[#333]">Senha</label>
              <div className="relative mt-2">
                <input id="senha" name="senha" type={showPassword ? "text" : "password"} inputMode="numeric"
                  pattern="[0-9]*" autoComplete="off" autoFocus
                  className="govbr-sso-input pr-11" placeholder="Digite sua senha atual" value={password}
                  onChange={(e) => setPassword(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-0 top-0 h-[42px] w-11 flex items-center justify-center text-[#333]">
                  {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
              {error && <p role="alert" className="text-[13px] text-destructive mt-2">{error}</p>}
              <button type="submit" disabled={loading || password.length < 6}
                className="mt-7 w-full h-11 rounded-full bg-primary text-primary-foreground text-[14px] font-bold active:scale-[0.98] transition-transform disabled:opacity-60">
                {loading ? "Entrando..." : "Entrar"}
              </button>
            </form>
            <button type="button" onClick={resetToCpf}
              className="mt-3 w-full h-11 rounded-full border-2 border-primary bg-white text-primary text-[14px] font-bold active:scale-[0.98] transition-transform">
              Cancelar
            </button>
            <p className="mt-6 text-center text-[14px] text-primary underline cursor-default select-none">Esqueci minha senha</p>
          </div>
          <p className="mt-9 text-center text-[14px] text-primary underline cursor-default select-none">Ficou com dúvidas?</p>
        </main>
      </div>
    );
  }

  const OPTIONS: { icon: string; label: string; badge?: boolean; green?: boolean }[] = [
    { icon: iconBank, label: "Login com seu banco", badge: true, green: true },
    { icon: iconApp, label: "Seu aplicativo gov.br" },
    { icon: iconToken, label: "Seu certificado digital" },
    { icon: iconCloud, label: "Seu certificado digital em nuvem" },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#fafafa] text-[#333] flex flex-col font-raleway">
      {header}

      <main className="flex-1 flex justify-center px-[11%] pt-7 pb-10">
        <div className="w-full max-w-[440px] self-start bg-white rounded shadow-[0_1px_8px_rgba(0,0,0,0.22)] px-4 pt-5 pb-6">
          <h1 className="text-[16px] font-semibold text-[#333]">Identifique-se no gov.br com:</h1>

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

          <p className="mt-6 pb-1.5 text-[13px] font-medium text-[#333] border-b-2 border-[#333]">Outras opções de identificação:</p>
          <ul className="mt-4 space-y-4 text-[14px] text-[#444] cursor-default select-none">
            {OPTIONS.map((o) => (
              <li key={o.label} className={`flex items-center gap-3 ${o.green ? "text-[#168821]" : ""}`}>
                <span className="w-[30px] h-[30px] shrink-0 flex items-center justify-center">
                  <img src={o.icon} alt="" width={30} height={30} className="w-[30px] h-[30px] object-contain" decoding="async" />
                </span>
                <span className="whitespace-nowrap">{o.label}</span>
                {o.badge && (
                  <span className="bg-[#168821] text-white text-[6px] font-bold tracking-wide px-1 py-[3px] leading-none whitespace-nowrap shrink-0">SUA CONTA SERÁ PRATA</span>
                )}
              </li>
            ))}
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
