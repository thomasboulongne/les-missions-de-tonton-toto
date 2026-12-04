import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Box, Button, Text } from "@radix-ui/themes";
import { AUTH_REQUIRED_EVENT } from "../../lib/api";
import { getSession } from "../../lib/auth";
import type { Session } from "../../lib/auth";
import { SessionContext } from "./SessionContext";
import styles from "./Auth.module.css";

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
      <Box className={styles.screen}>
        <Box className={styles.panel}>
          <Text size="6">📡</Text>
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
    );
  }

  if (!session) {
    return (
      <Box className={styles.screen}>
        <Text size="5">🤖</Text>
      </Box>
    );
  }

  return (
    <SessionContext.Provider value={{ session, refresh }}>
      {children}
    </SessionContext.Provider>
  );
}
