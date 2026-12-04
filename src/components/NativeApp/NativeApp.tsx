import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Box, Button, Heading, Text } from "@radix-ui/themes";
import { useNavigate } from "react-router-dom";
import {
  getAppUser,
  setAppUser,
  startPath,
  type AppUser,
} from "../../lib/appUser";
import { isNativeApp, loadNativeApp } from "../../lib/platform";
import { Mascot } from "../Mascot";
import { MissionControl } from "../MissionControl";
import styles from "./NativeApp.module.css";

/**
 * What the Android and iOS apps add around the website: the splash screen
 * goes away once the site is drawn, a tapped notification opens its page,
 * and the first launch asks who uses the app. On the website, just the site.
 */
export function NativeApp({ children }: { children: ReactNode }) {
  return isNativeApp() ? <InApp>{children}</InApp> : <>{children}</>;
}

function InApp({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(getAppUser);
  const open = useEffectEvent((path: string) => navigate(path));

  useEffect(() => {
    let stop: (() => void) | undefined;
    let stopped = false;
    loadNativeApp()?.then((app) => {
      app.hideSplashScreen();
      if (!stopped) stop = app.onNotificationTap((path) => open(path));
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }, []);

  if (!user) {
    return (
      <WhoUsesTheApp
        onChoose={(next) => {
          setAppUser(next);
          setUser(next);
          navigate(startPath(next), { replace: true });
        }}
      />
    );
  }
  return <>{children}</>;
}

function WhoUsesTheApp({ onChoose }: { onChoose: (user: AppUser) => void }) {
  return (
    <MissionControl>
      <Box className={styles.screen}>
        <div className={styles.panel} data-testid="who-uses-the-app">
          <Mascot pose="hello" size={136} className={styles.mascot} />
          <Heading size="6" className={styles.title}>
            Qui utilise cette app ?
          </Heading>
          <Button size="4" onClick={() => onChoose("kid")}>
            🚀 Je fais les missions
          </Button>
          <Button size="4" variant="soft" onClick={() => onChoose("admin")}>
            🔧 Je suis Tonton Toto
          </Button>
          <Text size="2" color="gray">
            Tu pourras changer plus tard, en bas de la page.
          </Text>
        </div>
      </Box>
    </MissionControl>
  );
}

/**
 * In the apps, a link at the bottom of the page to choose again who uses
 * this phone or tablet. Nothing on the website.
 */
export function ChangeAppUser() {
  if (!isNativeApp()) return null;
  return (
    <footer className={styles.footer}>
      <Button
        variant="ghost"
        color="gray"
        size="1"
        onClick={() => {
          setAppUser(null);
          // Back to the first launch's question.
          window.location.replace("/");
        }}
      >
        📱 Changer d'utilisateur
      </Button>
    </footer>
  );
}
