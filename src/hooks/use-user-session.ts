import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getSession, type UserDoc } from "@/lib/session";

/** Current signed-in document user; sends visitors without a session back to the start page. */
export function useUserSession(): UserDoc | null {
  const navigate = useNavigate();
  const [doc, setDoc] = useState<UserDoc | null>(() => getSession());

  useEffect(() => {
    const current = getSession();
    if (!current) {
      navigate("/", { replace: true });
      return;
    }
    setDoc(current);
  }, [navigate]);

  return doc;
}
