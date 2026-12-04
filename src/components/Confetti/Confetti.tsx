import { useEffect, useRef } from "react";
import gsap from "gsap";
import styles from "./Confetti.module.css";

// Mission control's neon colours, and white.
const COLORS = ["#00e5ff", "#ffd84d", "#39e58c", "#c77dff", "#ff4d6d", "#ffffff"];
const PIECES = 60;

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A burst of confetti from the middle of the screen, once, when it mounts.
 * It never blocks a tap, and devices that ask for less motion get none.
 */
export function Confetti() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;

    const { innerWidth: width, innerHeight: height } = window;
    const random = gsap.utils.random;
    const timeline = gsap.timeline({
      onComplete: () => {
        root.style.display = "none";
      },
    });

    Array.from(root.children).forEach((piece) => {
      const startX = width / 2 + random(-30, 30);
      const startY = height * 0.4;
      const peakX = startX + random(-width * 0.4, width * 0.4);
      const peakY = startY - random(height * 0.15, height * 0.4);
      timeline
        .set(piece, { x: startX, y: startY, opacity: 1, rotation: random(0, 360) }, 0)
        .to(piece, { x: peakX, y: peakY, rotation: `+=${random(90, 360)}`, duration: 0.6, ease: "power2.out" }, 0)
        .to(
          piece,
          {
            x: peakX + random(-60, 60),
            y: height + 40,
            rotation: `+=${random(180, 720)}`,
            duration: random(1.4, 2.4),
            ease: "power1.in",
          },
          0.6,
        );
    });

    return () => {
      timeline.kill();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={styles.root}
      aria-hidden="true"
      data-testid="confetti"
    >
      {Array.from({ length: PIECES }, (_, index) => (
        <span
          key={index}
          className={`${styles.piece} ${index % 3 === 0 ? styles.round : ""}`}
          style={{ background: COLORS[index % COLORS.length] }}
        />
      ))}
    </div>
  );
}
