import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AVATAR_EVENT, avatarSrc, getLocalAvatar, initials, removeLocalAvatar, saveLocalAvatar, type UserDoc,
} from "@/lib/session";

interface Props {
  doc: UserDoc;
  className?: string;
  /** When true, tapping the picture lets the user change it. */
  editable?: boolean;
}

const UserAvatar = ({ doc, className = "w-11 h-11", editable = true }: Props) => {
  const [src, setSrc] = useState<string | null>(() => avatarSrc(doc));
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const refresh = () => { setSrc(avatarSrc(doc)); setBroken(false); };
    refresh();
    window.addEventListener(AVATAR_EVENT, refresh);
    return () => window.removeEventListener(AVATAR_EVENT, refresh);
  }, [doc]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await saveLocalAvatar(doc, file);
      toast.success("Foto atualizada.");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível atualizar a foto.");
    }
  };

  const picture = (
    <span className={`${className} rounded-full overflow-hidden border-2 border-border bg-muted flex items-center justify-center shrink-0 shadow-sm`}>
      {src && !broken ? (
        <img src={src} alt="Foto do usuário" className="w-full h-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <span className="text-sm font-bold text-primary">{initials(doc.full_name) || "?"}</span>
      )}
    </span>
  );

  if (!editable) return picture;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Alterar foto do perfil" className="rounded-full">
        {picture}
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} data-testid="avatar-input" />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xs rounded-2xl">
          <DialogHeader>
            <DialogTitle>Foto do perfil</DialogTitle>
            <DialogDescription>Escolha uma foto sua para aparecer no topo do app.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center py-2">
            <UserAvatar doc={doc} className="w-24 h-24" editable={false} />
          </div>
          <div className="space-y-2">
            <button type="button" onClick={() => inputRef.current?.click()}
              className="w-full rounded-full py-2.5 bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2">
              <Camera className="w-4 h-4" /> Escolher foto
            </button>
            {getLocalAvatar(doc) && (
              <button type="button" onClick={() => { removeLocalAvatar(doc); setOpen(false); }}
                className="w-full rounded-full py-2.5 border border-border text-sm font-semibold text-destructive flex items-center justify-center gap-2">
                <Trash2 className="w-4 h-4" /> Remover minha foto
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default UserAvatar;
