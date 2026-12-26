// First-owner signup rule, kept free of Deno/Supabase imports so it can be unit tested.

export interface OwnerDeps {
  countOwners(): Promise<number>;
  createUser(email: string, password: string): Promise<{ id?: string; error?: string }>;
  /** conflict = another owner was registered at the same moment. */
  grantOwner(userId: string): Promise<{ ok: boolean; conflict?: boolean }>;
  deleteUser(userId: string): Promise<void>;
}

export interface OwnerResult {
  status: number;
  body: { success: boolean; signup_open?: boolean; message: string; email?: string };
}

const CLOSED: OwnerResult = {
  status: 403,
  body: { success: false, signup_open: false, message: "Cadastro desativado. O dono do sistema já foi registrado." },
};

export async function registerOwner(
  deps: OwnerDeps,
  input: { email?: unknown; password?: unknown },
): Promise<OwnerResult> {
  if ((await deps.countOwners()) > 0) return CLOSED;

  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");

  if (!email || email.length > 255 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { status: 400, body: { success: false, message: "Informe um email válido" } };
  }
  if (password.length < 8) {
    return { status: 400, body: { success: false, message: "A senha deve ter no mínimo 8 caracteres" } };
  }
  if (password.length > 72) {
    return { status: 400, body: { success: false, message: "A senha deve ter no máximo 72 caracteres" } };
  }

  const created = await deps.createUser(email, password);
  if (!created.id) {
    return { status: 400, body: { success: false, message: created.error || "Não foi possível criar a conta do dono" } };
  }

  const granted = await deps.grantOwner(created.id);
  if (!granted.ok) {
    // Roll back the account so nobody is left registered without being the owner.
    await deps.deleteUser(created.id);
    if (granted.conflict) return CLOSED;
    return { status: 500, body: { success: false, message: "Erro ao conceder permissão de dono" } };
  }

  return {
    status: 200,
    body: {
      success: true,
      signup_open: false,
      message: "Conta do dono criada com sucesso. O cadastro foi desativado automaticamente.",
      email,
    },
  };
}
