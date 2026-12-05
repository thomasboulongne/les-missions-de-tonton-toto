import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  Badge,
  Button,
  Flex,
  IconButton,
  Text,
  TextField,
  Theme,
} from "@radix-ui/themes";
import {
  changesProgram,
  clearProgram,
  createWorkspace,
  resizeWorkspace,
  saveProgram,
  type Dialogs,
  type Workspace,
} from "../editor/blockly";
import { Link, useSearchParams } from "react-router-dom";
import { highlightPython } from "../editor/highlight";
import { generatePython, type SerializedWorkspace } from "../editor/python";
import { readProgram, writeProgram } from "../editor/saved";
import { missionFromSearch } from "../lib/atelier";
import { SendToRobot } from "../components/SendToRobot";
import { loadNativeApp } from "../lib/platform";
import styles from "./Editor.module.css";

/** Served by the scratchBlocksMedia plugin in vite.config.ts. */
const MEDIA = "/blocks-media/";

/** A question from the editor, shown in the page's dialog. */
type Ask =
  | { kind: "prompt"; message: string; value: string; done: (text: string | null) => void }
  | {
      kind: "confirm";
      title?: string;
      message: string;
      action?: string;
      danger?: boolean;
      done: (ok: boolean) => void;
    }
  | { kind: "alert"; message: string; done: () => void };

/**
 * The atelier: mBlock's blocks for the mBot2, all in the palette from the
 * start, and the Python they make for the CyberPi. Opened for a mission
 * (`?mission=12`), it keeps that mission's program, which goes with the
 * mission when he sends it; opened on its own, it is a sandbox.
 */
export function Editor() {
  const [search] = useSearchParams();
  const missionId = missionFromSearch(search);
  const host = useRef<HTMLDivElement>(null);
  const workspace = useRef<Workspace | null>(null);
  const [python, setPython] = useState("");
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [showPython, setShowPython] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);

  // Light status bar icons over the dark header, in the Android and iOS apps.
  useEffect(() => {
    loadNativeApp()?.then((app) => app.setSystemBarsFor("dark"));
    return () => {
      loadNativeApp()?.then((app) => app.setSystemBarsFor("light"));
    };
  }, []);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const dialogs: Dialogs = {
      prompt: (message, value, done) => setAsk({ kind: "prompt", message, value, done }),
      confirm: (message, done) => setAsk({ kind: "confirm", message, done }),
      alert: (message, done) => setAsk({ kind: "alert", message, done: () => done?.() }),
    };
    const editor = createWorkspace(container, {
      media: MEDIA,
      dialogs,
      program: readProgram(missionId),
    });
    workspace.current = editor;

    const update = () => {
      const state = saveProgram(editor);
      setPython(generatePython(state as SerializedWorkspace));
      setHistory({
        undo: editor.getUndoStack().length > 0,
        redo: editor.getRedoStack().length > 0,
      });
      writeProgram(missionId, state);
    };
    update();

    let timer: number | undefined;
    editor.addChangeListener((event) => {
      if (!changesProgram(event)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 200);
    });

    // The Python panel opening, a rotated tablet: the blocks fill the space.
    const observer = new ResizeObserver(() => resizeWorkspace(editor));
    observer.observe(container);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      editor.dispose();
      workspace.current = null;
    };
  }, [missionId]);

  // What the robot gets: the blocks as they are now, not as the panel last showed them.
  const program = () =>
    workspace.current
      ? generatePython(saveProgram(workspace.current) as SerializedWorkspace)
      : python;

  const confirmClear = () =>
    setAsk({
      kind: "confirm",
      title: "Tout effacer ?",
      message: "Tous les blocs de la page et les variables partent. « Annuler » les ramène.",
      action: "Tout effacer",
      danger: true,
      done: (ok) => {
        if (ok && workspace.current) clearProgram(workspace.current);
      },
    });

  return (
    <div className={styles.page} data-testid="editor">
      <Theme appearance="dark" asChild>
        <header className={styles.header}>
          <Flex align="center" gap="2" className={styles.brand}>
            {missionId && (
              <IconButton
                asChild
                size="3"
                variant="ghost"
                color="gray"
                className={styles.back}
              >
                <Link to="/" aria-label="Retour à la mission" title="Retour à la mission">
                  <BackIcon />
                </Link>
              </IconButton>
            )}
            <h1 className={styles.title}>Atelier</h1>
            <Badge color="cyan" variant="soft" className={styles.badge}>
              aperçu
            </Badge>
          </Flex>
          <Flex align="center" gap="1">
            <IconButton
              size="3"
              variant="ghost"
              color="gray"
              aria-label="Annuler"
              title="Annuler"
              disabled={!history.undo}
              onClick={() => workspace.current?.undo(false)}
            >
              <UndoIcon />
            </IconButton>
            <IconButton
              size="3"
              variant="ghost"
              color="gray"
              aria-label="Rétablir"
              title="Rétablir"
              disabled={!history.redo}
              onClick={() => workspace.current?.undo(true)}
            >
              <UndoIcon flipped />
            </IconButton>
            <IconButton
              size="3"
              variant="ghost"
              color="gray"
              aria-label="Tout effacer"
              title="Tout effacer"
              onClick={confirmClear}
            >
              <TrashIcon />
            </IconButton>
            <Button
              size="3"
              variant={showPython ? "solid" : "soft"}
              aria-pressed={showPython}
              aria-label="Python"
              className={styles.pythonToggle}
              onClick={() => setShowPython((shown) => !shown)}
            >
              <CodeIcon />
              <span className={styles.pythonLabel}>Python</span>
            </Button>
            <SendToRobot program={program} />
          </Flex>
        </header>
      </Theme>

      <main className={styles.main}>
        <div className={styles.workspace}>
          <div ref={host} className={styles.blockly} />
        </div>
        {showPython && <PythonPanel code={python} onClose={() => setShowPython(false)} />}
      </main>

      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}

function PythonPanel({ code, onClose }: { code: string; onClose: () => void }) {
  const lines = useMemo(() => highlightPython(code), [code]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <Theme appearance="dark" asChild>
      <aside className={styles.python} aria-label="Python" data-testid="python">
        <div className={styles.pythonHeader}>
          <div className={styles.pythonHeading}>
            <h2 className={styles.pythonTitle}>Python</h2>
            <Text size="1" className={styles.pythonHint}>
              Ce que le CyberPi recevra
            </Text>
          </div>
          <Button
            size="2"
            variant="soft"
            onClick={() => {
              navigator.clipboard?.writeText(code).then(
                () => setCopied(true),
                () => {},
              );
            }}
          >
            {copied ? "Copié ✓" : "Copier"}
          </Button>
          <IconButton size="2" variant="ghost" color="gray" aria-label="Fermer" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
        <pre className={styles.code}>
          <code>
            {lines.map((tokens, i) => (
              <span key={i} className={styles.line}>
                {tokens.map((token, j) => (
                  <span key={j} className={styles[token.kind]}>
                    {token.text}
                  </span>
                ))}
                {"\n"}
              </span>
            ))}
          </code>
        </pre>
      </aside>
    </Theme>
  );
}

/**
 * The editor's questions: a name for a new variable or message, « supprimer
 * ces blocs ? », a name already taken.
 */
function AskDialog({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Ask | null>(null);
  // A new question starts from its own default answer.
  if (ask !== shown) {
    setShown(ask);
    setText(ask?.kind === "prompt" ? ask.value : "");
  }

  const answer = (ok: boolean) => {
    if (!ask) return;
    onClose();
    if (ask.kind === "prompt") ask.done(ok ? text : null);
    else if (ask.kind === "confirm") ask.done(ok);
    else ask.done();
  };

  let body: ReactNode = null;
  if (ask?.kind === "prompt") {
    body = (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          answer(true);
        }}
      >
        <AlertDialog.Title>{ask.message}</AlertDialog.Title>
        <AlertDialog.Description size="2" className={styles.visuallyHidden}>
          Écris un nom, puis OK.
        </AlertDialog.Description>
        <TextField.Root
          size="3"
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={ask.message}
        />
        <Flex gap="3" mt="4" justify="end">
          <Button type="button" variant="soft" color="gray" onClick={() => answer(false)}>
            Annuler
          </Button>
          <Button type="submit" disabled={!text.trim()}>
            OK
          </Button>
        </Flex>
      </form>
    );
  } else if (ask?.kind === "confirm") {
    body = (
      <>
        <AlertDialog.Title>{ask.title ?? ask.message}</AlertDialog.Title>
        <AlertDialog.Description
          size="2"
          className={ask.title ? undefined : styles.visuallyHidden}
        >
          {ask.message}
        </AlertDialog.Description>
        <Flex gap="3" mt="4" justify="end">
          <Button variant="soft" color="gray" onClick={() => answer(false)}>
            Annuler
          </Button>
          <Button color={ask.danger ? "red" : undefined} onClick={() => answer(true)}>
            {ask.action ?? "OK"}
          </Button>
        </Flex>
      </>
    );
  } else if (ask?.kind === "alert") {
    body = (
      <>
        <AlertDialog.Title>{ask.message}</AlertDialog.Title>
        <AlertDialog.Description size="2" className={styles.visuallyHidden}>
          {ask.message}
        </AlertDialog.Description>
        <Flex gap="3" mt="4" justify="end">
          <Button onClick={() => answer(true)}>OK</Button>
        </Flex>
      </>
    );
  }

  return (
    <AlertDialog.Root
      open={ask !== null}
      onOpenChange={(open) => {
        if (!open) answer(false);
      }}
    >
      <AlertDialog.Content maxWidth="420px">{body}</AlertDialog.Content>
    </AlertDialog.Root>
  );
}

function Icon({ children, flipped }: { children: ReactNode; flipped?: boolean }) {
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
      style={flipped ? { transform: "scaleX(-1)" } : undefined}
    >
      {children}
    </svg>
  );
}

function UndoIcon({ flipped }: { flipped?: boolean }) {
  return (
    <Icon flipped={flipped}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Icon>
  );
}

function BackIcon() {
  return (
    <Icon>
      <path d="M15 18l-6-6 6-6" />
    </Icon>
  );
}

function TrashIcon() {
  return (
    <Icon>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v5M14 11v5" />
    </Icon>
  );
}

function CodeIcon() {
  return (
    <Icon>
      <path d="m8 7-5 5 5 5" />
      <path d="m16 7 5 5-5 5" />
    </Icon>
  );
}

function CloseIcon() {
  return (
    <Icon>
      <path d="M18 6 6 18M6 6l12 12" />
    </Icon>
  );
}
