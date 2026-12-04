import { useEffect, useState, type ReactNode } from "react";
import { Button, Text } from "@radix-ui/themes";
import { isNativeApp } from "../../lib/platform";
import {
  disablePush,
  enablePush,
  getPushState,
  PUSH_STATE_EVENT,
  type PushRole,
  type PushState,
} from "../../lib/pushNotifications";
import styles from "./NotificationToggle.module.css";

type Variant = "kid-review" | "kid-mission" | "admin";

const COPY: Record<
  Variant,
  {
    on: string;
    enable: string;
    unavailable?: string;
    unsupported?: string;
    "other-role"?: string;
  }
> = {
  "kid-review": {
    on: "🔔 Tu recevras une notification dès que Tonton Toto aura répondu !",
    enable: "🔔 Préviens-moi quand Tonton Toto répond",
  },
  "kid-mission": {
    on: "🔔 Tu seras prévenu dès qu'une nouvelle mission arrive !",
    enable: "🔔 Préviens-moi quand une nouvelle mission arrive",
  },
  admin: {
    on: "🔔 Cet appareil reçoit une notification à chaque mission envoyée.",
    enable: "🔔 Me prévenir quand mon neveu envoie une mission",
    unavailable:
      "Les notifications ne sont pas configurées : ajoute VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY et VAPID_SUBJECT dans Netlify (voir le README).",
    unsupported: "Ce navigateur ne peut pas recevoir de notifications.",
    "other-role":
      "📱 Cet appareil reçoit les notifications de ton neveu. Avec le bouton ci-dessous, il recevra les tiennes à la place.",
  },
};

const IOS_TIP = {
  kid: "📲 Pour être prévenu sur iPhone ou iPad : dans Safari, touche le bouton Partager puis « Sur l'écran d'accueil », et ouvre l'app depuis ton écran d'accueil.",
  admin:
    "📲 Sur iPhone ou iPad, ajoute l'app à l'écran d'accueil (Partager puis « Sur l'écran d'accueil ») et ouvre-la depuis là pour recevoir les notifications.",
};

const DENIED = {
  kid: "🔕 Les notifications sont bloquées sur cet appareil. Demande à un adulte de les autoriser dans les réglages.",
  admin:
    "🔕 Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du navigateur, puis recharge la page.",
};

// In the Android and iOS apps.
const APP_COPY = {
  unavailable:
    "Les notifications de l'app ne sont pas encore configurées : il faut la clé Apple (iPhone) ou le compte Firebase (Android) dans Netlify, et pour Android une app construite avec google-services.json (voir docs/applications-mobiles.md).",
  denied:
    "🔕 Les notifications sont bloquées pour l'app. Autorise-les dans les réglages du téléphone (Tonton Toto, puis Notifications).",
};

const ENABLE_FAILED = {
  kid: "Oups, ça n'a pas marché. Réessaie !",
  admin:
    "Impossible d'activer les notifications sur cet appareil. Réessaie dans un instant.",
};

/** Shows whether this device gets notifications, with a button to turn them on. */
export function NotificationToggle({ variant }: { variant: Variant }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const who: PushRole = variant === "admin" ? "admin" : "kid";
  const inApp = isNativeApp();
  const copy =
    inApp && variant === "admin"
      ? { ...COPY.admin, unavailable: APP_COPY.unavailable }
      : COPY[variant];

  useEffect(() => {
    let active = true;
    const refresh = () => {
      getPushState(who).then(
        (next) => active && setState(next),
        () => active && setState("unsupported"),
      );
    };
    refresh();
    window.addEventListener(PUSH_STATE_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(PUSH_STATE_EVENT, refresh);
    };
  }, [who]);

  const handleEnable = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setState(await enablePush(who));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      setState(await disablePush(who));
    } finally {
      setBusy(false);
    }
  };

  const enableButton = (
    <Button size="2" variant="soft" onClick={handleEnable} disabled={busy}>
      {busy ? "⏳ Un instant..." : copy.enable}
    </Button>
  );

  let content: ReactNode = null;
  switch (state) {
    case "on":
      content = (
        <>
          <Text size="2">{copy.on}</Text>
          {who === "admin" && (
            <Button
              size="1"
              variant="ghost"
              color="gray"
              onClick={handleDisable}
              disabled={busy}
            >
              Désactiver sur cet appareil
            </Button>
          )}
        </>
      );
      break;
    case "off":
      content = enableButton;
      break;
    case "other-role":
      // On the admin card, say whose notifications the device gets before
      // offering to switch it to Thomas's. The kid pages leave Thomas's
      // phone alone.
      content = copy["other-role"] ? (
        <>
          <Text size="2">{copy["other-role"]}</Text>
          {enableButton}
        </>
      ) : null;
      break;
    case "ios-install":
      content = <Text size="2">{IOS_TIP[who]}</Text>;
      break;
    case "denied":
      content = (
        <Text size="2">
          {inApp && who === "admin" ? APP_COPY.denied : DENIED[who]}
        </Text>
      );
      break;
    case "unavailable":
    case "unsupported":
      content = copy[state] ? (
        <Text size="2" color="gray">
          {copy[state]}
        </Text>
      ) : null;
      break;
  }

  if (!content) return null;

  return (
    <div
      className={`${styles.toggle} ${who === "admin" ? styles.admin : ""}`}
      data-testid="notification-toggle"
      data-state={state}
    >
      {content}
      {failed && (
        <Text size="2" color="red" role="alert">
          {ENABLE_FAILED[who]}
        </Text>
      )}
    </div>
  );
}
