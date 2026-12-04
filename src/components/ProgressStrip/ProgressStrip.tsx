import { stickerFor } from "../../lib/stickers";
import type { ProgressStep } from "../../types";
import styles from "./ProgressStrip.module.css";

interface ProgressStripProps {
  steps: ProgressStep[];
}

function label(step: ProgressStep): string {
  switch (step.state) {
    case "done":
      return `Réussie : ${step.title}`;
    case "current":
      return `En cours : ${step.title}`;
    default:
      return "À débloquer";
  }
}

/**
 * How far the nephew is: the sticker of each mission he succeeded, the one
 * he is on, and the ones still locked.
 */
export function ProgressStrip({ steps }: ProgressStripProps) {
  if (steps.length === 0) return null;
  const done = steps.filter((step) => step.state === "done").length;
  const total = steps.length;

  return (
    <section className={styles.strip} aria-label="Ta progression">
      <p className={styles.heading}>
        {done < total
          ? `Mission ${done + 1} sur ${total}`
          : total === 1
            ? "🏆 Mission réussie\u00a0!"
            : `🏆 Les ${total} missions réussies\u00a0!`}
      </p>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li
            key={step.id}
            className={`${styles.step} ${styles[step.state]}`}
            title={label(step)}
            aria-label={label(step)}
          >
            <span aria-hidden="true">
              {step.state === "done"
                ? stickerFor(step.id)
                : step.state === "current"
                  ? "🎯"
                  : "🔒"}
            </span>
          </li>
        ))}
      </ol>
      {done > 0 && (
        <p className={styles.caption}>
          {done === 1
            ? "1 autocollant gagné"
            : `${done} autocollants gagnés`}
        </p>
      )}
    </section>
  );
}
