import { useEffect, useRef } from "react";
import { useAnimationStore } from "../../stores/animationStore";
import styles from "./Radar.module.css";

/** Where the blips sit on the radar, in % of its size, and their colour:
 * above and below the wordmark (which covers about 42% to 58% of the
 * radar's height), inside the band the header shows (30% to 70%). */
const BLIPS = [
  { x: 20, y: 63, tone: styles.yellow },
  { x: 37, y: 36, tone: styles.cyan },
  { x: 79, y: 64, tone: styles.green },
];

/**
 * The radar behind the wordmark: rings, a sweep that turns, and a few
 * blips. Decoration only.
 */
export function Radar() {
  const radarRef = useRef<HTMLDivElement>(null);
  const blipRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const register = useAnimationStore((state) => state.register);
  const unregister = useAnimationStore((state) => state.unregister);

  useEffect(() => {
    const radar = radarRef.current;
    const blips = blipRefs.current.filter(
      (blip): blip is HTMLSpanElement => blip !== null
    );
    if (!radar || blips.length !== BLIPS.length) return;

    register("radar", { rings: radar, blips });
    return () => {
      unregister("radar");
    };
  }, [register, unregister]);

  return (
    <div ref={radarRef} className={styles.radar} aria-hidden="true">
      {BLIPS.map((blip, index) => (
        <span
          key={index}
          ref={(node) => {
            blipRefs.current[index] = node;
          }}
          className={`${styles.blip} ${blip.tone}`}
          style={{ left: `${blip.x}%`, top: `${blip.y}%` }}
        />
      ))}
    </div>
  );
}
