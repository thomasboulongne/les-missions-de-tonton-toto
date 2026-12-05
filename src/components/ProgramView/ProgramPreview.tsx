import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog, Flex, IconButton, SegmentedControl } from "@radix-ui/themes";
import { highlightPython } from "../../editor/highlight";
import { generatePython } from "../../editor/python";
import { createViewer, frameBlocks, resizeViewer } from "../../editor/viewer";
import type { Program } from "../../types";
import styles from "./ProgramView.module.css";

type View = "blocks" | "python";

interface ProgramPreviewProps {
  program: Program;
  label: string;
}

/**
 * The picture of the program, and the full screen view it opens: the
 * blocks to move around and zoom into, or their Python.
 */
export default function ProgramPreview({ program, label }: ProgramPreviewProps) {
  // null: the full screen view is closed.
  const [view, setView] = useState<View | null>(null);

  return (
    <>
      <div className={styles.frame}>
        <ProgramCanvas program={program} interactive={false} />
        {/* Over the picture: a tap opens it, and a finger on it scrolls
            the page, as anywhere else. */}
        <button
          type="button"
          className={styles.enlarge}
          aria-label={`${label} : voir en grand`}
          onClick={() => setView("blocks")}
        />
      </div>
      <Flex gap="2" mt="2" wrap="wrap">
        <Button size="1" variant="soft" onClick={() => setView("blocks")}>
          🔍 Voir en grand
        </Button>
        <Button size="1" variant="soft" color="gray" onClick={() => setView("python")}>
          🐍 Python
        </Button>
      </Flex>

      <Dialog.Root
        open={view !== null}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
      >
        <Dialog.Content maxWidth="1100px" className={styles.dialog}>
          <Flex align="center" gap="3" wrap="wrap" className={styles.dialogHeader}>
            <Dialog.Title size="4" mb="0" className={styles.dialogTitle}>
              {label}
            </Dialog.Title>
            <SegmentedControl.Root
              size="2"
              value={view ?? "blocks"}
              onValueChange={(value) => setView(value as View)}
            >
              <SegmentedControl.Item value="blocks">Blocs</SegmentedControl.Item>
              <SegmentedControl.Item value="python">Python</SegmentedControl.Item>
            </SegmentedControl.Root>
            <Dialog.Close>
              <IconButton size="2" variant="ghost" color="gray" aria-label="Fermer">
                <CloseIcon />
              </IconButton>
            </Dialog.Close>
          </Flex>
          <Dialog.Description size="1" color="gray" mb="2">
            {view === "python"
              ? "Ce que le CyberPi reçoit pour ces blocs."
              : "Lecture seule : glisse pour te déplacer, pince ou utilise + et − pour zoomer."}
          </Dialog.Description>
          {view === "python" ? (
            <PythonCode program={program} />
          ) : (
            <div className={styles.full}>
              <ProgramCanvas program={program} interactive />
            </div>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </>
  );
}

/** The blocks, drawn by the block library in a box that fills its parent. */
function ProgramCanvas({ program, interactive }: { program: Program; interactive: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let workspace: ReturnType<typeof createViewer>;
    try {
      workspace = createViewer(container, program, { interactive });
    } catch (error) {
      // A block this version of the atelier doesn't know, for one: a note
      // where the blocks would be.
      console.warn("Program not drawn:", error);
      const note = document.createElement("p");
      note.className = `${styles.placeholder} ${styles.unreadable}`;
      note.textContent = "Ces blocs ne s'affichent pas ici. Leur Python reste lisible.";
      container.append(note);
      return () => note.remove();
    }
    // A rotated tablet, a wider window: the picture shows the whole
    // program again; the full screen view keeps where Thomas was.
    const observer = new ResizeObserver(() => {
      resizeViewer(workspace);
      if (!interactive) frameBlocks(workspace);
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      workspace.dispose();
    };
  }, [program, interactive]);

  return (
    <div
      ref={host}
      className={`${styles.canvas} ${interactive ? "" : styles.picture}`}
    />
  );
}

function PythonCode({ program }: { program: Program }) {
  const lines = useMemo(() => highlightPython(generatePython(program)), [program]);
  return (
    <pre className={styles.code} data-testid="program-python">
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
  );
}

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
