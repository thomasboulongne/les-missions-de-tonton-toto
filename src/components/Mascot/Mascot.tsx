import { useId } from "react";
import styles from "./Mascot.module.css";

/**
 * The mascot: the nephew's own mBot2, as a field agent of mission control.
 * Drawn from the real robot: the ultrasonic sensor's two round sensors are
 * its eyes, the CyberPi on top shows its mood on its screen, and its radio
 * antenna talks to the QG (Tonton Toto).
 *
 * - hello: the app's first question. A heart on its screen.
 * - waiting: his mission is with Tonton. It listens, dots on its screen.
 * - sending: his mission leaves. An arrow, and the antenna broadcasts.
 * - celebrating: Tonton approved it. Star eyes, a star, it jumps.
 * - coaching: to rework. A wink and a light bulb.
 * - resting: every mission is done. It sleeps and recharges.
 * - noSignal: the app can't reach the QG. Worried, no signal.
 *
 * Decoration only: the text next to it says what happens.
 */
export type MascotPose =
  | "hello"
  | "waiting"
  | "sending"
  | "celebrating"
  | "coaching"
  | "resting"
  | "noSignal";

const CYAN = "#00e5ff";
const YELLOW = "#ffd84d";
const GREEN = "#39e58c";
const PINK = "#ff4d6d";
const PURPLE = "#c77dff";

const LEFT_EYE = { x: 61, y: 107 };
const RIGHT_EYE = { x: 99, y: 107 };
const ANTENNA_TIP = { x: 112, y: 17 };
const DROOPING_TIP = { x: 120, y: 31 };

/** A five-pointed star centred on 0 0, as a path. */
function star(outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (-90 + i * 36) * (Math.PI / 180);
    return `${(radius * Math.cos(angle)).toFixed(2)} ${(
      radius * Math.sin(angle)
    ).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}

const EYE_STAR = star(7.5, 3.2);
const SCREEN_STAR = star(10, 4.2);

/** Radio waves on both sides of the antenna's tip. */
function wave(radius: number, side: 1 | -1): string {
  const dx = (0.64 * radius).toFixed(2);
  const dy = (0.77 * radius).toFixed(2);
  const x = side === 1 ? ANTENNA_TIP.x + Number(dx) : ANTENNA_TIP.x - Number(dx);
  return `M${x} ${ANTENNA_TIP.y - Number(dy)}A${radius} ${radius} 0 0 ${
    side === 1 ? 1 : 0
  } ${x} ${ANTENNA_TIP.y + Number(dy)}`;
}

const WAVES = [7, 12, 17].flatMap((radius) => [
  wave(radius, 1),
  wave(radius, -1),
]);

type EyeLook =
  | "open"
  | "lookUp"
  | "happy"
  | "star"
  | "closed"
  | "worried";

const EYES: Record<MascotPose, [EyeLook, EyeLook]> = {
  hello: ["open", "open"],
  waiting: ["lookUp", "lookUp"],
  sending: ["happy", "happy"],
  celebrating: ["star", "star"],
  coaching: ["happy", "open"],
  resting: ["closed", "closed"],
  noSignal: ["worried", "worried"],
};

/** What the LEDs around one sensor show, drawn around 0 0. */
function EyeLight({ look, side }: { look: EyeLook; side: 1 | -1 }) {
  switch (look) {
    case "open":
    case "lookUp": {
      const [dx, dy] = look === "lookUp" ? [2.5, -3] : [0, 0];
      return (
        <g className={styles.blink}>
          <circle cx={dx} cy={dy} r="5.5" fill={CYAN} />
          <circle cx={dx + 2} cy={dy - 2} r="1.7" fill="white" />
        </g>
      );
    }
    case "happy":
      return (
        <path
          d="M-6 2.5Q0-6.5 6 2.5"
          fill="none"
          stroke={CYAN}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      );
    case "star":
      return <path className={styles.twinkle} d={EYE_STAR} fill={YELLOW} />;
    case "closed":
      return (
        <path
          d="M-6 0Q0 5.5 6 0"
          fill="none"
          stroke={CYAN}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      );
    case "worried":
      // The outer side droops: a worried look, on both eyes.
      return side === -1 ? (
        <path d="M-5.5 0.5L5.5-3.5A5.6 5.6 0 1 1-5.5 0.5Z" fill={CYAN} />
      ) : (
        <path d="M5.5 0.5L-5.5-3.5A5.6 5.6 0 1 0 5.5 0.5Z" fill={CYAN} />
      );
  }
}

/** The CyberPi's screen, centred on 80 58. */
function Screen({ pose }: { pose: MascotPose }) {
  switch (pose) {
    case "hello":
      return (
        <path
          className={styles.beat}
          d="M80 66.5C70 59.5 70.5 50 76.5 50.5C78.8 50.7 80 53 80 53C80 53 81.2 50.7 83.5 50.5C89.5 50 90 59.5 80 66.5Z"
          fill={PINK}
        />
      );
    case "waiting":
      return (
        <g fill={CYAN}>
          {[70, 80, 90].map((x, i) => (
            <circle
              key={x}
              className={styles.dot}
              style={{ animationDelay: `${i * 0.25}s` }}
              cx={x}
              cy="58"
              r="3"
            />
          ))}
        </g>
      );
    case "sending":
      return (
        <path
          className={styles.rise}
          d="M80 47L89 56.5H84V68H76V56.5H71Z"
          fill={CYAN}
        />
      );
    case "celebrating":
      return (
        <g transform="translate(80 58)">
          <path className={styles.twinkle} d={SCREEN_STAR} fill={YELLOW} />
        </g>
      );
    case "coaching":
      return (
        <g>
          <circle cx="80" cy="55" r="6.5" fill={YELLOW} />
          <rect x="76.5" y="60.5" width="7" height="5" rx="1.5" fill="#c9d3e6" />
          <path
            d="M80 44.5V46.5M69.5 55H71.5M88.5 55H90.5M72.5 47.5L74 49M87.5 47.5L86 49"
            stroke={YELLOW}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      );
    case "resting":
      return (
        <g>
          <rect
            x="68"
            y="51"
            width="22"
            height="14"
            rx="2.5"
            fill="none"
            stroke={GREEN}
            strokeWidth="2"
          />
          <rect x="90" y="55" width="2.5" height="6" rx="1" fill={GREEN} />
          {[70.5, 77, 83.5].map((x, i) => (
            <rect
              key={x}
              className={styles[`charge${i + 1}`]}
              x={x}
              y="53.5"
              width="4.5"
              height="9"
              rx="1"
              fill={GREEN}
            />
          ))}
        </g>
      );
    case "noSignal":
      return (
        <g>
          <path
            d="M70 66V62M76 66V59M82 66V55M88 66V51"
            stroke="#6b7194"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M68.5 49L91.5 68"
            stroke={PINK}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
  }
}

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 123)`}>
      <circle r="21" fill="#202440" stroke="#5a6390" strokeWidth="2.5" />
      <circle r="12.5" fill="#4b5482" />
      <g className={styles.spokes}>
        <path
          d="M0-11.5V11.5M-10-5.75L10 5.75M-10 5.75L10-5.75"
          stroke="#8b93ad"
          strokeWidth="2.4"
        />
      </g>
      <circle r="4.5" fill={CYAN} />
    </g>
  );
}

export function Mascot({
  pose,
  size = 128,
  className,
}: {
  pose: MascotPose;
  size?: number;
  className?: string;
}) {
  const id = useId();
  const bodyFill = `${id}-body`;
  const [leftEye, rightEye] = EYES[pose];
  const drooping = pose === "noSignal";
  const tip = drooping ? DROOPING_TIP : ANTENNA_TIP;

  return (
    <svg
      viewBox="0 0 160 160"
      width={size}
      height={size}
      className={`${styles.mascot} ${styles[pose]} ${className ?? ""}`}
      aria-hidden="true"
      focusable="false"
      data-pose={pose}
    >
      <defs>
        <linearGradient id={bodyFill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4c9dff" />
          <stop offset="1" stopColor="#1d63c9" />
        </linearGradient>
      </defs>

      <ellipse
        className={styles.shadow}
        cx="80"
        cy="148"
        rx="48"
        ry="5"
        fill="rgb(0 0 0 / 0.45)"
      />

      <g className={styles.robot}>
        {(pose === "waiting" || pose === "sending") && (
          <g
            className={styles.waves}
            fill="none"
            stroke={CYAN}
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            {WAVES.map((d, i) => (
              <path
                key={d}
                d={d}
                style={{ animationDelay: `${Math.floor(i / 2) * 0.3}s` }}
              />
            ))}
          </g>
        )}

        {/* The radio antenna, to talk to the QG. */}
        <path
          d={drooping ? "M100 40Q108 24 120 31" : "M100 40L112 17"}
          fill="none"
          stroke="#8b93ad"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle
          className={styles.antennaTip}
          cx={tip.x}
          cy={tip.y}
          r="4.5"
          fill={drooping ? PINK : YELLOW}
        />

        {/* The CyberPi, its screen and its LEDs. */}
        <rect
          x="50"
          y="38"
          width="60"
          height="46"
          rx="9"
          fill="#2b2f4d"
          stroke="#474e7a"
          strokeWidth="1.5"
        />
        <rect
          x="58"
          y="44"
          width="44"
          height="28"
          rx="5"
          fill="#060913"
          stroke="rgb(0 229 255 / 0.35)"
        />
        <Screen pose={pose} />
        {[CYAN, GREEN, YELLOW, PINK, PURPLE].map((color, i) => (
          <circle key={color} cx={66 + i * 7} cy="78" r="1.8" fill={color} />
        ))}

        <Wheel x={30} />
        <Wheel x={130} />

        {/* The chassis. */}
        <rect
          x="24"
          y="80"
          width="112"
          height="52"
          rx="16"
          fill={`url(#${bodyFill})`}
          stroke="#0e3b80"
          strokeWidth="1.5"
        />
        <rect
          x="36"
          y="83"
          width="88"
          height="3"
          rx="1.5"
          fill="white"
          opacity="0.35"
        />

        {/* The ultrasonic sensor: the face. */}
        <rect
          x="38"
          y="89"
          width="84"
          height="36"
          rx="18"
          fill="#0f1222"
          stroke="#2c3152"
          strokeWidth="1.5"
        />
        {[
          { eye: LEFT_EYE, look: leftEye, side: -1 as const },
          { eye: RIGHT_EYE, look: rightEye, side: 1 as const },
        ].map(({ eye, look, side }) => (
          <g key={side} transform={`translate(${eye.x} ${eye.y})`}>
            <circle r="14" fill="#c9d3e6" />
            <circle r="11" fill="#0b0f1f" />
            <EyeLight look={look} side={side} />
          </g>
        ))}

        {/* The line follower under the face. */}
        <rect x="66" y="127" width="28" height="6" rx="3" fill="#0f1222" />
        {[CYAN, GREEN, YELLOW, PINK].map((color, i) => (
          <circle key={color} cx={71 + i * 6} cy="130" r="1.2" fill={color} />
        ))}
      </g>

      {pose === "celebrating" && (
        <g className={styles.sparkles}>
          {[
            { x: 20, y: 40, color: YELLOW, scale: 1 },
            { x: 142, y: 52, color: CYAN, scale: 0.8 },
            { x: 12, y: 86, color: PINK, scale: 0.7 },
            { x: 150, y: 96, color: YELLOW, scale: 0.9 },
          ].map(({ x, y, color, scale }, i) => (
            <g
              key={`${x}-${y}`}
              transform={`translate(${x} ${y}) scale(${scale})`}
            >
              <path
                style={{ animationDelay: `${i * 0.2}s` }}
                d="M0-9Q1.5-1.5 9 0Q1.5 1.5 0 9Q-1.5 1.5-9 0Q-1.5-1.5 0-9Z"
                fill={color}
              />
            </g>
          ))}
        </g>
      )}

      {pose === "resting" && (
        <g
          className={styles.zzz}
          fill="none"
          stroke={CYAN}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {[
            { x: 118, y: 30, size: 6 },
            { x: 130, y: 16, size: 8 },
            { x: 144, y: 2, size: 10 },
          ].map(({ x, y, size }, i) => (
            <path
              key={x}
              style={{ animationDelay: `${i * 0.6}s` }}
              d={`M${x} ${y}h${size}l-${size} ${size}h${size}`}
            />
          ))}
        </g>
      )}

      {pose === "sending" && (
        <g
          className={styles.speed}
          stroke={CYAN}
          strokeWidth="2.4"
          strokeLinecap="round"
        >
          <path d="M4 98H16" />
          <path d="M0 110H14" />
          <path d="M6 122H16" />
        </g>
      )}
    </svg>
  );
}
