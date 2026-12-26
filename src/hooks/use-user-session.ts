import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getFaceToken, getSession, type UserDoc } from "@/lib/session";

/** Current signed-in document user; sends visitors without a session back to the start page. */
export function useUserSession(): UserDoc | null {
  const navigate = useNavigate();
  const [doc, setDoc] = useState<UserDoc | null>(() => (getFaceToken() ? null : getSession()));

  useEffect(() => {
    const current = getSession();
    if (!current) {
      navigate("/", { replace: true });
      return;
    }
    // The face must be confirmed on the first access of a generated login.
    if (getFaceToken()) {
      navigate("/reconhecimento-facial", { replace: true });
      return;
    }
    setDoc(current);
  }, [navigate]);

  return doc;
}
