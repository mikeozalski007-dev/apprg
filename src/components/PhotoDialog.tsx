import { useRef } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import UserAvatar from "@/components/UserAvatar";
import { getLocalAvatar, removeLocalAvatar, saveLocalAvatar, type UserDoc } from "@/lib/session";

interface Props {
  doc: UserDoc;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Lets the user pick a new profile photo (kept on this device) or go back to the document photo. */
const PhotoDialog = ({ doc, open, onOpenChange }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await saveLocalAvatar(doc, file);
      toast.success("Foto atualizada.");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível atualizar a foto.");
    }
  };

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} data-testid="avatar-input" />
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xs rounded-2xl">
          <DialogHeader>
            <DialogTitle>Foto do perfil</DialogTitle>
            <DialogDescription>Escolha uma foto sua para aparecer no app.</DialogDescription>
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
              <button type="button" onClick={() => { removeLocalAvatar(doc); onOpenChange(false); }}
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

export default PhotoDialog;
