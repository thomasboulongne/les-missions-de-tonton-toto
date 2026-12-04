import { createContext, useContext } from "react";
import type { Session } from "../../lib/auth";

export interface SessionContextValue {
  session: Session;
  refresh: () => Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value)
    throw new Error("useSession must be used inside <SessionProvider>");
  return value;
}
