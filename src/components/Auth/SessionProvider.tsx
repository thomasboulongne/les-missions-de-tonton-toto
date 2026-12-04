import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Box, Button, Text } from "@radix-ui/themes";
import { AUTH_REQUIRED_EVENT } from "../../lib/api";
import { getSession } from "../../lib/auth";
import type { Session } from "../../lib/auth";
import { Mascot } from "../Mascot";
import { MissionControl } from "../MissionControl";
import { SessionContext } from "./SessionContext";
import styles from "./Auth.module.css";

/**
 * Before the session is known, the screen already takes the look of the
 * page it leads to: the nephew's dark console, or the admin's light page.
 */
function Backdrop({ children }: { children: ReactNode }) {
  return window.location.pathname.startsWith("/admin") ? (
    <>{children}</>
  ) : (
    <MissionControl>{children}</MissionControl>
  );
}

/**
 * Loads who the visitor is (nephew, Thomas, or nobody yet) once, and again
 * whenever an API call answers 401 (e.g. after a code change).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      getSession().then(
        (next) => {
          setSession(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    load();
    window.addEventListener(AUTH_REQUIRED_EVENT, load);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, load);
  }, [load]);

  if (failed && !session) {
    return (
      <Backdrop>
        <Box className={styles.screen}>
          <Box className={styles.panel}>
            <Mascot pose="noSignal" size={112} />
            <Text size="4" weight="bold">
              Impossible de joindre Tonton Toto
            </Text>
            <Text size="2" color="gray">
              Vérifie la connexion internet, puis réessaie.
            </Text>
            <Button size="3" onClick={() => refresh()}>
              🔄 Réessayer
            </Button>
          </Box>
        </Box>
      </Backdrop>
    );
  }

  if (!session) {
    // The agent only shows if the session is slow to come, so a quick
    // start doesn't flash it.
    return (
      <Backdrop>
        <Box className={styles.screen}>
          <Mascot pose="waiting" size={112} className={styles.slowStart} />
        </Box>
      </Backdrop>
    );
  }

  return (
    <SessionContext.Provider value={{ session, refresh }}>
      {children}
    </SessionContext.Provider>
  );
}
