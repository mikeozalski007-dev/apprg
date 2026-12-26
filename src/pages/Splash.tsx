import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import splashHero from "@/assets/splash-hero.webp?inline";

const Splash = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const session = localStorage.getItem("rg_session");
    if (session) {
      try {
        const doc = JSON.parse(session);
        if (new Date(doc.expires_at) > new Date()) {
          navigate("/inicio", { replace: true });
          return;
        }
      } catch {
        localStorage.removeItem("rg_session");
      }
    }
  }, [navigate]);

  return (
    <div className="min-h-[100dvh] bg-card flex flex-col">
      {/* Preserve the original artwork proportions, regardless of viewport height. */}
      <div className="w-full shrink-0">
        <img
          src={splashHero}
          alt="gov.br"
          className="w-full h-auto"
          loading="eager"
          decoding="sync"
          style={{ display: 'block' }}
        />
      </div>

      {/* Bottom actions */}
      <div className="w-full px-8 py-4 space-y-3 flex-1 flex flex-col justify-center bg-card">
        <button
          onClick={() => navigate("/login")}
          className="w-full rounded-full py-3.5 font-semibold text-base text-primary-foreground transition-all hover:opacity-90 active:scale-[0.98] bg-primary"
        >
          Entrar com gov.br
        </button>

        <p className="text-center text-sm text-muted-foreground">
          Clique para <span className="font-bold">criar</span> ou{" "}
          <span className="font-bold">acessar</span> sua conta gov.br
        </p>

        <div className="flex flex-col items-center gap-2.5">
          <span className="flex items-center gap-2 text-primary font-medium text-sm">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="12" r="11" stroke="currentColor" strokeWidth="2"/>
              <path d="M7 12.5l3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Gerar código de acesso
          </span>

          <span className="flex items-center gap-2 text-primary font-medium text-sm">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="2" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              <rect x="14" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              <rect x="2" y="14" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              <rect x="14" y="14" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              <rect x="4" y="4" width="4" height="4" fill="currentColor"/>
              <rect x="16" y="4" width="4" height="4" fill="currentColor"/>
              <rect x="4" y="16" width="4" height="4" fill="currentColor"/>
            </svg>
            Ler QR Code
          </span>
        </div>
      </div>

      <div className="text-right w-full pr-4 pb-2 text-xs text-muted-foreground">3.9.12</div>
    </div>
  );
};

export default Splash;
