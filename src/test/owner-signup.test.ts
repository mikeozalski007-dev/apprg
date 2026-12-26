import { describe, it, expect } from "vitest";
import { registerOwner, type OwnerDeps } from "../../supabase/functions/admin-signup/logic";

function fakeBackend() {
  const users: string[] = [];
  const owners: string[] = [];
  const deps: OwnerDeps = {
    countOwners: async () => owners.length,
    createUser: async (email) => { users.push(email); return { id: email }; },
    grantOwner: async (id) => {
      if (owners.length > 0) return { ok: false, conflict: true };
      owners.push(id);
      return { ok: true };
    },
    deleteUser: async (id) => { users.splice(users.indexOf(id), 1); },
  };
  return { deps, users, owners };
}

describe("cadastro do dono", () => {
  it("o primeiro a se cadastrar vira dono", async () => {
    const b = fakeBackend();
    const res = await registerOwner(b.deps, { email: " Dono@Exemplo.com ", password: "senha-forte-1" });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(b.owners).toEqual(["dono@exemplo.com"]);
  });

  it("o segundo cadastro é recusado e não cria conta", async () => {
    const b = fakeBackend();
    await registerOwner(b.deps, { email: "dono@exemplo.com", password: "senha-forte-1" });
    const res = await registerOwner(b.deps, { email: "outro@exemplo.com", password: "senha-forte-2" });
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(b.users).toEqual(["dono@exemplo.com"]);
  });

  it("dois cadastros no mesmo instante: só um vira dono e a outra conta é desfeita", async () => {
    const b = fakeBackend();
    // Both pass the "no owner yet" check before either one is granted.
    b.deps.countOwners = async () => 0;
    const [a, c] = await Promise.all([
      registerOwner(b.deps, { email: "a@exemplo.com", password: "senha-forte-1" }),
      registerOwner(b.deps, { email: "b@exemplo.com", password: "senha-forte-2" }),
    ]);
    expect([a.status, c.status].sort()).toEqual([200, 403]);
    expect(b.owners).toHaveLength(1);
    expect(b.users).toEqual(b.owners);
  });
});
