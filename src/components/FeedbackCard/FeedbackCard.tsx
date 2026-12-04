import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Confetti } from '../Confetti';
import { Mascot } from '../Mascot';
import { stickerFor } from '../../lib/stickers';
import type { SubmissionWithMission } from '../../types';
import styles from './FeedbackCard.module.css';

interface FeedbackCardProps {
  submission: SubmissionWithMission;
  onDismiss: () => void;
}

// The home page fades its content in (see useHomeAnimations): wait until
// this card shows before the confetti, at most this long.
const MAX_WAIT_MS = 5000;

/** True once the element is on screen and no longer fully transparent. */
function useShown(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const start = performance.now();
    let frame = 0;
    const check = () => {
      const element = ref.current;
      const visible =
        !!element &&
        (typeof element.checkVisibility !== 'function' ||
          element.checkVisibility({ opacityProperty: true }));
      if (visible || performance.now() - start > MAX_WAIT_MS) setShown(true);
      else frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [ref, enabled]);

  return shown;
}

export function FeedbackCard({ submission, onDismiss }: FeedbackCardProps) {
  const isApproved = submission.status === 'approved';
  const cardRef = useRef<HTMLDivElement>(null);
  const celebrate = useShown(cardRef, isApproved);

  return (
    <div
      ref={cardRef}
      className={`${styles.card} ${isApproved ? styles.approved : styles.needsWork}`}
    >
      {/* In the body: the card moves and clips while it is revealed. */}
      {celebrate && createPortal(<Confetti />, document.body)}

      <div className={styles.iconWrapper}>
        <Mascot pose={isApproved ? 'celebrating' : 'coaching'} size={120} />
      </div>

      <div className={styles.header}>
        {isApproved ? (
          <h2 className={`${styles.title} ${styles.stamp}`}>Mission accomplie&nbsp;!</h2>
        ) : (
          <h2 className={styles.title}>Presque ! Un petit réglage et c'est bon</h2>
        )}
        <p className={styles.missionTitle}>
          {submission.mission_title}
        </p>
      </div>

      {submission.review_notes && (
        <div className={styles.message}>
          <div className={styles.messageLabel}>
            🤖 Tonton Toto dit :
          </div>
          <p className={styles.messageText}>
            "{submission.review_notes}"
          </p>
        </div>
      )}

      {!submission.review_notes && (
        <div className={styles.message}>
          <p className={styles.messageText}>
            {isApproved
              ? 'Bravo, tu as super bien travaillé ! Continue comme ça !'
              : 'Jette un œil à ta mission, tu y es presque !'
            }
          </p>
        </div>
      )}

      {isApproved && (
        <div className={styles.sticker}>
          <span className={styles.stickerEmoji} aria-hidden="true">
            {stickerFor(submission.mission_id)}
          </span>
          <span>Nouvel autocollant pour ta collection&nbsp;!</span>
        </div>
      )}

      <div className={styles.actions}>
        <button className={styles.dismissButton} onClick={onDismiss}>
          {isApproved ? '✨ Trop cool !' : "💪 J'y retourne !"}
        </button>
      </div>
    </div>
  );
}
