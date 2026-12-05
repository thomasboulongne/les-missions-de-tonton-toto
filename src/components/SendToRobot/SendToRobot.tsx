import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertDialog, Button, Flex, Progress } from "@radix-ui/themes";
import {
  problemOf,
  sendProgram,
  unlessCancelled,
  type Problem,
  type RobotChoice,
  type Step,
} from "../../robot/cyberpi";
import { pickRobot } from "../../robot/pickRobot";
import styles from "./SendToRobot.module.css";

type Failure = Exclude<Problem, "cancelled">;

type Phase =
  | { step: "choosing" }
  | Step
  | { step: "done"; restarted: boolean }
  | { step: "failed"; problem: Failure };

const PROBLEMS: Record<Failure, { title: string; text: string }> = {
  unsupported: {
    title: "Pas de Bluetooth ici",
    text:
      "Ce navigateur ne sait pas parler au robot. Ouvre l'atelier dans l'appli, ou dans " +
      "Chrome sur un ordinateur ou une tablette Android.",
  },
  appUpdate: {
    title: "Mets l'appli à jour",
    text: "Cette version de l'appli ne sait pas encore parler au robot. Installe la dernière.",
  },
  bluetoothOff: {
    title: "Le Bluetooth est éteint",
    text: "Allume le Bluetooth, puis réessaie.",
  },
  permission: {
    title: "Le Bluetooth n'est pas autorisé",
    text: "Autorise l'atelier à utiliser le Bluetooth dans les réglages, puis réessaie.",
  },
  notFound: {
    title: "Aucun robot trouvé",
    text: "Allume le robot et approche-le, puis réessaie.",
  },
  noConnection: {
    title: "Pas de connexion au robot",
    text:
      "Vérifie qu'il est allumé et tout près. Ferme mBlock s'il est ouvert : le robot ne " +
      "parle qu'à un appareil à la fois.",
  },
  noReply: {
    title: "Le robot ne répond pas",
    text:
      "Allume-le avec son interrupteur : branché en USB seulement, il écoute mais ne répond " +
      "pas. Ferme aussi mBlock s'il est ouvert.",
  },
  lost: {
    title: "La connexion s'est coupée",
    text: "Rapproche-toi du robot, puis réessaie.",
  },
  unknown: {
    title: "Ça n'a pas marché",
    text: "Réessaie. Si ça recommence, éteins le robot puis rallume-le.",
  },
};

/** Nothing to try again with: another browser, or a newer app. */
const FINAL: Problem[] = ["unsupported", "appUpdate"];
/** Maybe not the robot that's on: another one in the list may be. */
const OTHER_ROBOT: Problem[] = ["notFound", "noConnection", "noReply", "lost"];

/** The robot picked last: picked again without the list, until the page reloads. */
let lastRobot: RobotChoice | null = null;

/**
 * « Envoyer »: sends the program to the robot over Bluetooth, which then
 * restarts and runs it. `program` gives the Python to send, once the robot
 * is picked.
 */
export function SendToRobot({ program }: { program: () => string }) {
  const [phase, setPhase] = useState<Phase | null>(null);
  const sending = useRef<AbortController | null>(null);

  // Leaving the atelier stops a sending.
  useEffect(() => () => sending.current?.abort(), []);

  const send = async (otherRobot = false) => {
    if (sending.current) return;
    const controller = new AbortController();
    sending.current = controller;
    try {
      let robot = otherRobot ? null : lastRobot;
      if (!robot) {
        setPhase({ step: "choosing" });
        // First thing after the tap: browsers show their list only then.
        robot = await unlessCancelled(pickRobot(), controller.signal);
        lastRobot = robot;
      }
      const restarted = await sendProgram(robot, program(), setPhase, {
        signal: controller.signal,
      });
      setPhase({ step: "done", restarted });
    } catch (error) {
      const problem = problemOf(error);
      setPhase(problem === "cancelled" ? null : { step: "failed", problem });
    } finally {
      sending.current = null;
    }
  };

  const stop = () => sending.current?.abort();
  const close = () => setPhase(null);
  const stopButton = (label: string) => (
    <Button variant="soft" color="gray" onClick={stop}>
      {label}
    </Button>
  );

  let title = "";
  let text = "";
  let progress: number | null = null;
  let buttons: ReactNode = null;
  switch (phase?.step) {
    case "choosing":
      title = "Choisis ton robot";
      text = "Dans la liste, touche le nom qui commence par « Makeblock ».";
      buttons = stopButton("Annuler");
      break;
    case "connecting":
      title = "Connexion au robot…";
      text = "Garde-le allumé, tout près.";
      buttons = stopButton("Arrêter");
      break;
    case "sending":
      title = "Envoi du programme…";
      text = "Garde le robot tout près.";
      progress = Math.round((phase.done / phase.total) * 100);
      buttons = stopButton("Arrêter");
      break;
    case "restarting":
      title = "Le robot redémarre…";
      text = "Il va lancer ton programme.";
      break;
    case "done":
      title = phase.restarted ? "C'est parti !" : "Programme envoyé";
      text = phase.restarted
        ? "Le robot a reçu ton programme et le lance."
        : "Éteins le robot, puis rallume-le pour lancer ton programme.";
      buttons = <Button onClick={close}>{phase.restarted ? "Super !" : "OK"}</Button>;
      break;
    case "failed": {
      ({ title, text } = PROBLEMS[phase.problem]);
      const final = FINAL.includes(phase.problem);
      buttons = (
        <>
          {OTHER_ROBOT.includes(phase.problem) && lastRobot && (
            <Button variant="ghost" className={styles.other} onClick={() => void send(true)}>
              Choisir un autre robot
            </Button>
          )}
          {final ? (
            <Button onClick={close}>OK</Button>
          ) : (
            <>
              <Button variant="soft" color="gray" onClick={close}>
                Fermer
              </Button>
              <Button onClick={() => void send()}>Réessayer</Button>
            </>
          )}
        </>
      );
      break;
    }
  }

  const busy = phase !== null && phase.step !== "done" && phase.step !== "failed";
  return (
    <>
      <Button
        size="3"
        className={styles.send}
        aria-label="Envoyer au robot"
        title="Envoyer le programme au robot"
        disabled={busy}
        onClick={() => void send()}
      >
        <SendIcon />
        <span className={styles.label}>Envoyer</span>
      </Button>
      <AlertDialog.Root
        open={phase !== null}
        onOpenChange={(open) => {
          if (open) return;
          if (busy) stop();
          else close();
        }}
      >
        <AlertDialog.Content maxWidth="420px" data-testid="send-to-robot">
          <AlertDialog.Title>{title}</AlertDialog.Title>
          {progress !== null && (
            <Progress
              size="3"
              value={progress}
              aria-label="Programme envoyé"
              className={styles.progress}
            />
          )}
          <AlertDialog.Description size="2">{text}</AlertDialog.Description>
          {buttons && (
            <Flex gap="3" mt="4" justify="end" align="center" wrap="wrap">
              {buttons}
            </Flex>
          )}
        </AlertDialog.Content>
      </AlertDialog.Root>
    </>
  );
}

function SendIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
    </svg>
  );
}
