import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Camera, CalendarDays, ChevronLeft, IdCard, Mail, MapPin, MapPinned, Phone, PersonStanding, Share2, User,
} from "lucide-react";
import { toast } from "sonner";
import govbrLogo from "@/assets/govbr-logo.png";
import BottomNav from "@/components/BottomNav";
import PhotoDialog from "@/components/PhotoDialog";
import UserAvatar from "@/components/UserAvatar";
import { useAvatarSrc } from "@/hooks/use-avatar-src";
import { useUserSession } from "@/hooks/use-user-session";
import { formatCPF } from "@/lib/cpf-utils";
import {
  type ContactData, type UserDoc, formatBirthDate, formatPhone, getContact, initials, isValidEmail, saveContact,
} from "@/lib/session";

const NOT_INFORMED = "Não Informado";

const Field = ({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) => (
  <div className="flex items-start gap-5 py-4">
    <Icon className="w-7 h-7 mt-3 text-primary shrink-0" strokeWidth={1.75} />
    <div className="min-w-0 flex-1">
      <p className="text-[13px] text-primary leading-tight">{label}</p>
      <p className="mt-1 text-[17px] leading-snug text-foreground break-words">{value}</p>
    </div>
  </div>
);

const inputClass =
  "mt-1 w-full rounded border border-border bg-background px-3 py-2 text-[16px] text-foreground " +
  "focus:outline-none focus:ring-2 focus:ring-ring";

const DadosContent = ({ doc }: { doc: UserDoc }) => {
  const navigate = useNavigate();
  const photo = useAvatarSrc(doc);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [contact, setContact] = useState<ContactData>(() => getContact(doc));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ContactData>(contact);
  const [errors, setErrors] = useState<{ phone?: string; email?: string }>({});

  const basic = {
    name: doc.full_name?.trim() || NOT_INFORMED,
    birth: formatBirthDate(doc.birth_date) || NOT_INFORMED,
    place: doc.birthplace?.trim() || NOT_INFORMED,
    mother: doc.mother_name?.trim() || NOT_INFORMED,
    cpf: formatCPF(doc.cpf),
  };

  const startEdit = () => { setDraft(contact); setErrors({}); setEditing(true); };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const next: ContactData = {
      phone: formatPhone(draft.phone),
      email: draft.email.trim(),
      address: draft.address.trim().slice(0, 200),
    };
    const found: { phone?: string; email?: string } = {};
    const phoneDigits = next.phone.replace(/\D/g, "");
    if (phoneDigits && phoneDigits.length < 10) found.phone = "Digite o telefone com DDD.";
    if (next.email && !isValidEmail(next.email)) found.email = "Digite um e-mail válido.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    saveContact(doc, next);
    setContact(next);
    setEditing(false);
    toast.success("Dados de contato salvos.");
  };

  const share = async () => {
    const text = [
      "Dados pessoais - gov.br",
      `Nome: ${basic.name}`,
      `Nascimento: ${basic.birth}`,
      `Naturalidade: ${basic.place}`,
      `Nome da Mãe: ${basic.mother}`,
      `CPF: ${basic.cpf}`,
    ].join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: "Dados pessoais", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast.success("Dados copiados.");
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return;
      toast.error("Não foi possível compartilhar.");
    }
  };

  return (
    <div className="min-h-screen bg-[hsl(0,0%,95%)]">
      <div className="mx-auto max-w-md min-h-screen bg-[hsl(0,0%,95%)] pb-40">
        <header className="bg-card flex items-center justify-between px-4 py-3">
          <img src={govbrLogo} alt="gov.br" className="h-8 object-contain" />
          <UserAvatar doc={doc} />
        </header>

        <div className="relative bg-[hsl(var(--govbr-blue-dark))] text-primary-foreground flex items-center justify-center py-3.5">
          <button type="button" onClick={() => navigate("/inicio")} aria-label="Voltar" className="absolute left-3">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[15px] font-medium">Dados pessoais</h1>
        </div>

        <button type="button" onClick={() => setPhotoOpen(true)} aria-label="Alterar foto"
          className="relative block w-full aspect-[471/340] bg-muted overflow-hidden">
          {photo && !photoBroken ? (
            <img src={photo} alt="Foto do titular" className="w-full h-full object-cover object-top"
              onError={() => setPhotoBroken(true)} />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-6xl font-bold text-primary/60">
              {initials(doc.full_name) || <User className="w-20 h-20" />}
            </span>
          )}
          <span className="absolute right-3 bottom-3 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center">
            <Camera className="w-5 h-5" />
          </span>
        </button>
        <PhotoDialog doc={doc} open={photoOpen} onOpenChange={(o) => { setPhotoOpen(o); if (!o) setPhotoBroken(false); }} />

        <main className="px-3.5 pt-4 space-y-4">
          <section className="bg-card rounded-md shadow-md px-5 pt-5 pb-2">
            <h2 className="text-[17px] font-semibold text-muted-foreground">Dados básicos</h2>
            <Field icon={User} label="Nome" value={basic.name} />
            <Field icon={CalendarDays} label="Nascimento" value={basic.birth} />
            <Field icon={MapPinned} label="Naturalidade" value={basic.place} />
            <Field icon={PersonStanding} label="Nome da Mãe" value={basic.mother} />
            <Field icon={IdCard} label="CPF" value={basic.cpf} />
          </section>

          <section className="bg-card rounded-md shadow-md px-5 pt-5 pb-2">
            <h2 className="text-[17px] font-semibold text-muted-foreground">Dados de contato</h2>
            {editing ? (
              <form id="contact-form" onSubmit={save} className="py-3 space-y-4">
                <label className="block text-[13px] text-primary">Telefone
                  <input type="tel" inputMode="tel" autoComplete="tel" className={inputClass} placeholder="(00) 00000-0000"
                    value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: formatPhone(e.target.value) })} />
                  {errors.phone && <span className="block mt-1 text-[12px] text-destructive">{errors.phone}</span>}
                </label>
                <label className="block text-[13px] text-primary">E-mail
                  <input type="email" inputMode="email" autoComplete="email" maxLength={120} className={inputClass}
                    placeholder="seu@email.com" value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
                  {errors.email && <span className="block mt-1 text-[12px] text-destructive">{errors.email}</span>}
                </label>
                <label className="block text-[13px] text-primary">Endereço
                  <input type="text" autoComplete="street-address" maxLength={200} className={inputClass}
                    placeholder="Rua, número, bairro, cidade" value={draft.address}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
                </label>
              </form>
            ) : (
              <>
                <Field icon={Phone} label="Telefone" value={contact.phone || NOT_INFORMED} />
                <Field icon={Mail} label="E-mail" value={contact.email || NOT_INFORMED} />
                <Field icon={MapPin} label="Endereço" value={contact.address || NOT_INFORMED} />
              </>
            )}
          </section>

          <div className="px-1 pt-1">
            {editing ? (
              <div className="flex gap-3">
                <button type="button" onClick={() => setEditing(false)}
                  className="flex-1 rounded-full border border-primary text-primary py-3 text-[14px] font-semibold">
                  Cancelar
                </button>
                <button type="submit" form="contact-form"
                  className="flex-1 rounded-full bg-primary text-primary-foreground py-3 text-[14px] font-semibold">
                  Salvar
                </button>
              </div>
            ) : (
              <button type="button" onClick={startEdit}
                className="w-full rounded-full bg-primary text-primary-foreground py-3 text-[14px] font-semibold active:scale-[0.98] transition-transform">
                Editar
              </button>
            )}
          </div>
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-24 mx-auto max-w-md pointer-events-none z-20 flex justify-end px-3.5">
        <button type="button" onClick={share} aria-label="Compartilhar"
          className="pointer-events-auto w-[52px] h-[52px] rounded-full bg-accent text-accent-foreground shadow-lg flex items-center justify-center active:scale-95 transition-transform">
          <Share2 className="w-6 h-6" />
        </button>
      </div>
      <BottomNav active="dados" />
    </div>
  );
};

const Dados = () => {
  const doc = useUserSession();
  if (!doc) return null;
  return <DadosContent doc={doc} />;
};

export default Dados;
