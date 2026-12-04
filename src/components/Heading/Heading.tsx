import { useEffect, useRef } from "react";
import styles from "./Heading.module.css";
import { useAnimationStore } from "../../stores/animationStore";

// A no-break space: an inline-block with a plain space in it has no width.
const title = "Tonton\u00a0Toto";

export function Heading({ className }: { className?: string }) {
  const headingTopLineRef = useRef<HTMLSpanElement>(null);
  const headingBottomLineRef = useRef<Array<HTMLSpanElement | null>>(
    Array.from(title).map(() => null)
  );
  const register = useAnimationStore((state) => state.register);
  const unregister = useAnimationStore((state) => state.unregister);

  useEffect(() => {
    if (
      !headingTopLineRef.current ||
      !headingBottomLineRef.current ||
      headingBottomLineRef.current.some((node) => node === null)
    )
      return;

    const bottomLineChars = headingBottomLineRef.current.filter(
      (node): node is HTMLSpanElement => node !== null
    );

    register("heading", {
      topLine: headingTopLineRef.current,
      bottomLineChars,
    });

    return () => {
      unregister("heading");
    };
  }, [register, unregister]);

  return (
    // One name for screen readers, instead of a letter at a time.
    <h1
      className={className ? `${styles.heading} ${className}` : styles.heading}
      aria-label="Les missions de Tonton Toto"
    >
      <span
        ref={headingTopLineRef}
        className={styles.headingTopLine}
        aria-hidden="true"
      >
        Les missions de
      </span>
      <span className={styles.headingBottomLine} aria-hidden="true">
        {title.split("").map((char, index) => (
          <span
            key={index}
            className={styles.headingBottomLineChar}
            ref={(node) => {
              if (node) headingBottomLineRef.current[index] = node;
            }}
          >
            {char}
          </span>
        ))}
      </span>
    </h1>
  );
}
