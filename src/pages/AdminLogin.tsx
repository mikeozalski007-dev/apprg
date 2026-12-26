import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Lock, AlertTriangle, UserPlus, Loader2, CheckCircle } from "lucide-react";


const MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const LOCKOUT_KEY = "admin_lockout";
const ATTEMPTS_KEY = "admin_attempts";

function getLockoutState(): { locked: boolean; remaining: number; attempts: number } {
  try {
    const lockStr = localStorage.getItem(LOCKOUT_KEY);
    const attStr = localStorage.getItem(ATTEMPTS_KEY);
    const attempts = attStr ? parseInt(attStr, 10) : 0;

    if (lockStr) {
      const lockUntil = parseInt(lockStr, 10);
      const now = Date.now();
      if (now < lockUntil) {
        return { locked: true, remaining: Math.ceil((lockUntil - now) / 60000), attempts };
      }
      // Lockout expired
      localStorage.removeItem(LOCKOUT_KEY);
      localStorage.removeItem(ATTEMPTS_KEY);
      return { locked: false, remaining: 0, attempts: 0 };
    }
    return { locked: false, remaining: 0, attempts };
  } catch {
    return { locked: false, remaining: 0, attempts: 0 };
  }
}

function recordFailedAttempt(): { locked: boolean; remaining: number; attempts: number } {
  const attStr = localStorage.getItem(ATTEMPTS_KEY);
  const attempts = (attStr ? parseInt(attStr, 10) : 0) + 1;
  localStorage.setItem(ATTEMPTS_KEY, attempts.toString());

  if (attempts >= MAX_ATTEMPTS) {
    const lockUntil = Date.now() + LOCKOUT_MINUTES * 60 * 1000;
    localStorage.setItem(LOCKOUT_KEY, lockUntil.toString());
    return { locked: true, remaining: LOCKOUT_MINUTES, attempts };
  }
  return { locked: false, remaining: 0, attempts };
}

function clearAttempts() {
  localStorage.removeItem(ATTEMPTS_KEY);
  localStorage.removeItem(LOCKOUT_KEY);
}

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lockState, setLockState] = useState(getLockoutState);

  // First-owner signup state
  const [signupOpen, setSignupOpen] = useState(false);
  const [checkingSignup, setCheckingSignup] = useState(true);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [signupError, setSignupError] = useState("");
  const [signupDone, setSignupDone] = useState(false);
  const [creating, setCreating] = useState(false);

  const navigate = useNavigate();

  // Is the first-owner registration still available?
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.functions.invoke("admin-signup", {
          body: { action: "status" },
        });
        if (!active) return;
        const open = Boolean((data as { signup_open?: boolean } | null)?.signup_open);
        setSignupOpen(open);
        setMode(open ? "signup" : "login");
      } catch {
        if (active) setSignupOpen(false);
      } finally {
        if (active) setCheckingSignup(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const handleOwnerSignup = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError("");

    if (signupPassword.length < 8) {
      setSignupError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (signupPassword !== signupConfirm) {
      setSignupError("As senhas não coincidem.");
      return;
    }

    setCreating(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("admin-signup", {
        body: { action: "signup", email: signupEmail.trim().toLowerCase(), password: signupPassword },
      });

      const payload = data as { success?: boolean; message?: string } | null;

      if (fnError || !payload?.success) {
        setSignupError(payload?.message || "Não foi possível criar a conta do dono.");
        setCreating(false);
        return;
      }

      clearAttempts();
      setSignupOpen(false);
      const ownerEmail = signupEmail.trim().toLowerCase();

      // No email confirmation: the owner goes straight into the panel.
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: ownerEmail, password: signupPassword });
      if (!signInError) {
        navigate("/admin/dashboard");
        return;
      }

      setSignupDone(true);
      setEmail(ownerEmail);
      setSignupPassword("");
      setSignupConfirm("");
      setMode("login");
    } catch {
      setSignupError("Erro de conexão. Tente novamente.");
    }
    setCreating(false);
  }, [signupEmail, signupPassword, signupConfirm, navigate]);

  // Update lockout timer
  useEffect(() => {
    if (!lockState.locked) return;
    const interval = setInterval(() => {
      const state = getLockoutState();
      setLockState(state);
      if (!state.locked) clearInterval(interval);
    }, 10000);
    return () => clearInterval(interval);
  }, [lockState.locked]);


  const handleLogin = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    // Check lockout
    const currentState = getLockoutState();
    if (currentState.locked) {
      setLockState(currentState);
      setError(`Conta bloqueada. Aguarde ${currentState.remaining} minuto(s).`);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (authError) {
        const state = recordFailedAttempt();
        setLockState(state);
        if (state.locked) {
          setError(`Muitas tentativas falhas. Conta bloqueada por ${LOCKOUT_MINUTES} minutos.`);
        } else {
          setError(`Credenciais inválidas. ${MAX_ATTEMPTS - state.attempts} tentativa(s) restante(s).`);
        }
        setLoading(false);
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        const state = recordFailedAttempt();
        setLockState(state);
        setError("Erro ao verificar usuário");
        setLoading(false);
        return;
      }

      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin");

      if (!roles || roles.length === 0) {
        await supabase.auth.signOut();
        const state = recordFailedAttempt();
        setLockState(state);
        setError("Acesso não autorizado");
        setLoading(false);
        return;
      }

      // Success - clear attempts
      clearAttempts();
      navigate("/admin/dashboard");
    } catch {
      setError("Erro de conexão");
    } finally {
      setLoading(false);
    }
  }, [email, password, navigate]);

  const attemptsRemaining = MAX_ATTEMPTS - lockState.attempts;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="govbr-card w-full max-w-md animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <div className="flex items-baseline gap-0.5">
            <span className="text-3xl font-extrabold text-primary">RG</span>
            <span className="text-3xl font-extrabold text-secondary">Digital</span>
            <span className="text-sm ml-2 text-muted-foreground">Admin</span>
          </div>
        </div>

        <h2 className="text-lg font-semibold text-foreground mb-1">
          {mode === "signup" ? "Criar conta do dono" : "Painel Administrativo"}
        </h2>
        <p className="text-sm text-muted-foreground mb-5">
          {mode === "signup"
            ? "Este é o primeiro acesso do sistema. Crie a conta do dono — depois disso o cadastro é desativado automaticamente e ninguém mais poderá se registrar."
            : "Área restrita. Acesso apenas para administradores autorizados."}
        </p>

        {signupDone && (
          <div className="flex items-start gap-2 bg-accent/10 border border-accent/30 rounded-lg p-3 mb-4">
            <CheckCircle className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <p className="text-sm text-foreground">
              Conta do dono criada com sucesso e <strong>cadastro desativado</strong>. Entre agora com seu email e senha.
            </p>
          </div>
        )}

        {checkingSignup ? (
          <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span className="text-sm">Verificando sistema...</span>
          </div>
        ) : mode === "signup" && signupOpen ? (
          <form onSubmit={handleOwnerSignup} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Email do dono</label>
              <input
                type="email"
                className="govbr-input mt-1"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                autoComplete="email"
                disabled={creating}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Senha (mín. 8 caracteres)</label>
              <input
                type="password"
                className="govbr-input mt-1"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={creating}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Confirmar senha</label>
              <input
                type="password"
                className="govbr-input mt-1"
                value={signupConfirm}
                onChange={(e) => setSignupConfirm(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={creating}
              />
            </div>

            {signupError && (
              <div className="flex items-start gap-2 bg-destructive/10 border border-destructive/20 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-destructive text-sm">{signupError}</p>
              </div>
            )}

            <button type="submit" className="govbr-btn w-full flex items-center justify-center gap-2" disabled={creating}>
              {creating ? <><Loader2 className="w-4 h-4 animate-spin" /> Criando conta...</> : <><UserPlus className="w-4 h-4" /> Criar conta do dono</>}
            </button>

            <button type="button" onClick={() => setMode("login")} className="w-full text-sm text-primary hover:underline">
              Já tenho conta — entrar
            </button>
          </form>
        ) : lockState.locked ? (
          <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4 text-center">
            <Lock className="w-8 h-8 text-destructive mx-auto mb-2" />
            <p className="font-semibold text-destructive mb-1">Acesso Bloqueado</p>
            <p className="text-sm text-muted-foreground">
              Muitas tentativas falhas. Aguarde <strong className="text-foreground">{lockState.remaining} minuto(s)</strong> para tentar novamente.
            </p>
          </div>
        ) : (

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Email</label>
              <input
                type="email"
                className="govbr-input mt-1"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@exemplo.com"
                required
                autoComplete="email"
                disabled={loading}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Senha</label>
              <input
                type="password"
                className="govbr-input mt-1"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                disabled={loading}
                minLength={6}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 bg-destructive/10 border border-destructive/20 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-destructive text-sm">{error}</p>
              </div>
            )}

            {lockState.attempts > 0 && !error && (
              <p className="text-xs text-muted-foreground">
                {attemptsRemaining} tentativa(s) restante(s) antes do bloqueio.
              </p>
            )}

            <button type="submit" className="govbr-btn w-full" disabled={loading}>
              {loading ? "Verificando..." : "Entrar"}
            </button>

            {signupOpen && (
              <button type="button" onClick={() => setMode("signup")} className="w-full text-sm text-primary hover:underline flex items-center justify-center gap-1">
                <UserPlus className="w-4 h-4" /> Primeiro acesso: criar conta do dono
              </button>
            )}
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground text-center">
            🔒 Conexão segura • Máximo de {MAX_ATTEMPTS} tentativas • Bloqueio automático de {LOCKOUT_MINUTES} min
          </p>
          {!checkingSignup && !signupOpen && (
            <p className="text-xs text-muted-foreground text-center mt-1">
              Cadastro de novas contas desativado — o dono do sistema já está registrado.
            </p>
          )}
        </div>

      </div>
    </div>
  );
};

export default AdminLogin;
