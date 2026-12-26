import { useEffect, useState } from "react";
import { AVATAR_EVENT, avatarSrc, type UserDoc } from "@/lib/session";

/** Profile picture of the user (own photo chosen on this device, else the document photo); updates when it changes. */
export function useAvatarSrc(doc: UserDoc): string | null {
  const [src, setSrc] = useState<string | null>(() => avatarSrc(doc));
  useEffect(() => {
    const refresh = () => setSrc(avatarSrc(doc));
    refresh();
    window.addEventListener(AVATAR_EVENT, refresh);
    return () => window.removeEventListener(AVATAR_EVENT, refresh);
  }, [doc]);
  return src;
}
