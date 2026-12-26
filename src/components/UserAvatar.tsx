import { useEffect, useState } from "react";
import PhotoDialog from "@/components/PhotoDialog";
import { useAvatarSrc } from "@/hooks/use-avatar-src";
import { initials, type UserDoc } from "@/lib/session";

interface Props {
  doc: UserDoc;
  className?: string;
  /** When true, tapping the picture lets the user change it. */
  editable?: boolean;
}

const UserAvatar = ({ doc, className = "w-11 h-11", editable = true }: Props) => {
  const src = useAvatarSrc(doc);
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => { setBroken(false); }, [src]);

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
      <PhotoDialog doc={doc} open={open} onOpenChange={setOpen} />
    </>
  );
};

export default UserAvatar;
