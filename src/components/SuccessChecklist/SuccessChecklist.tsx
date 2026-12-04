import { useId, useState } from "react";
import { Heading } from "@radix-ui/themes";
import { getTicks, saveTicks } from "../../lib/missionChecks";
import styles from "./SuccessChecklist.module.css";

interface SuccessChecklistProps {
  missionId: number;
  criteria: string[];
}

/**
 * "C'est réussi si…": the success criteria as a list he ticks while he tests
 * his robot. It teaches checking his own work before sending it, and the
 * ticks stay on the device until he comes back.
 */
export function SuccessChecklist({ missionId, criteria }: SuccessChecklistProps) {
  const headingId = useId();
  // Read once: the parent gives each mission and set of criteria its own
  // key, so another mission starts from its own saved ticks.
  const [ticks, setTicks] = useState(() => getTicks(missionId, criteria));

  const toggle = (index: number) => {
    const next = ticks.map((ticked, i) => (i === index ? !ticked : ticked));
    setTicks(next);
    saveTicks(missionId, criteria, next);
  };

  const done = ticks.filter(Boolean).length;
  const allDone = criteria.length > 0 && done === criteria.length;

  return (
    <section className={styles.checklist} aria-labelledby={headingId}>
      <Heading as="h2" size="4" id={headingId} className={styles.title}>
        ✅ C'est réussi si…
      </Heading>
      <p className={styles.help}>Teste ton robot et coche ce qui marche.</p>
      <ul className={styles.items}>
        {criteria.map((criterion, index) => (
          <li key={index}>
            <label
              className={`${styles.item} ${ticks[index] ? styles.ticked : ""}`}
            >
              <input
                type="checkbox"
                className={styles.input}
                checked={ticks[index] ?? false}
                onChange={() => toggle(index)}
              />
              <span className={styles.box} aria-hidden="true" />
              <span className={styles.label}>{criterion}</span>
            </label>
          </li>
        ))}
      </ul>
      <p
        className={`${styles.status} ${allDone ? styles.allDone : ""}`}
        aria-live="polite"
      >
        {allDone
          ? "🎉 Tout marche ! Envoie ta mission à Tonton."
          : `${done} sur ${criteria.length}`}
      </p>
    </section>
  );
}
