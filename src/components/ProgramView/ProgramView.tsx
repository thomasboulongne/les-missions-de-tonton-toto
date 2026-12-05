import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Box, Text } from "@radix-ui/themes";
import { blockCount, blocksText } from "../../editor/saved";
import type { Program } from "../../types";
import styles from "./ProgramView.module.css";

// The block library (about 2 MB) loads only once a program comes near the
// screen, like the atelier itself.
const ProgramPreview = lazy(() => import("./ProgramPreview"));

interface ProgramViewProps {
  program: Program;
  /** « 🧩 Programme » for Thomas, « 🧩 Mon programme » in the carnet. */
  label: string;
}

/**
 * A program sent from the atelier, read-only: a picture of its blocks that
 * opens in full screen, and its Python.
 */
export function ProgramView({ program, label }: ProgramViewProps) {
  const spot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const count = blockCount(program);

  // Many submissions with a program: only the ones on screen draw theirs.
  useEffect(() => {
    const element = spot.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  return (
    <Box className={styles.container} data-testid="program">
      <Text as="p" size="2" mb="2" weight="bold">
        {label}{" "}
        <Text weight="regular" color="gray">
          · {blocksText(count)}
        </Text>
      </Text>
      <div ref={spot}>
        {count === 0 ? (
          <div className={styles.frame}>
            <Text size="2" color="gray" className={styles.placeholder}>
              Aucun bloc dans ce programme.
            </Text>
          </div>
        ) : near ? (
          <Suspense fallback={<Waiting />}>
            <ProgramPreview program={program} label={label} />
          </Suspense>
        ) : (
          <Waiting />
        )}
      </div>
    </Box>
  );
}

function Waiting() {
  return (
    <div className={styles.frame}>
      <Text size="2" color="gray" className={styles.placeholder}>
        Chargement des blocs…
      </Text>
    </div>
  );
}
