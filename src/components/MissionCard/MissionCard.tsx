import { useRef, useEffect } from "react";
import { Box, Card, Heading, Text, Theme } from "@radix-ui/themes";
import { DifficultyBadge } from "../DifficultyBadge";
import { OptimizedImage } from "../OptimizedImage";
import { SuccessChecklist } from "../SuccessChecklist";
import type { Mission } from "../../types";
import styles from "./MissionCard.module.css";
import { useAnimationStore } from "../../stores/animationStore";

interface MissionCardProps {
  mission: Mission;
  compact?: boolean;
  /** Start hidden and let the Home page animation reveal it. */
  animated?: boolean;
  /** Success criteria he can tick while testing (the current mission). */
  checklist?: boolean;
}

export function MissionCard({
  mission,
  compact = false,
  animated = false,
  checklist = false,
}: MissionCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const register = useAnimationStore((state) => state.register);
  const unregister = useAnimationStore((state) => state.unregister);

  useEffect(() => {
    if (!animated || !cardRef.current) return;

    register("missionCard", cardRef.current);

    return () => {
      unregister("missionCard");
    };
  }, [register, unregister, animated]);

  // A briefing on paper, in the light theme even on the dark console: it
  // holds everything he reads, and dark ink on paper stays easy to read on
  // a tablet in daylight.
  return (
    <Theme appearance="light" hasBackground={false} asChild>
      <Card
        ref={cardRef}
        data-testid="mission-card"
        className={`${styles.card} ${compact ? styles.compact : ""} ${
          animated ? styles.hiddenUntilAnimated : ""
        }`}
      >
        {/* The hero: picture, title, difficulty and what to do. On a wide
            card the picture sits beside the rest, so it all fits on the
            first screen. */}
        <div
          className={
            mission.banner_image_url && !compact ? styles.heroSplit : undefined
          }
        >
          {mission.banner_image_url && (
            // A photo clipped to the folder.
            <div className={styles.photo}>
              <OptimizedImage
                src={mission.banner_image_url}
                alt={mission.title}
                className={styles.banner}
                sizes={
                  compact
                    ? "(max-width: 768px) 100vw, 400px"
                    : "(min-width: 1024px) 480px, 100vw"
                }
                widths={
                  compact ? [320, 400, 640] : [640, 768, 1024, 1280, 1536]
                }
              />
              {!compact && (
                <>
                  <PaperClip />
                  <TopSecret />
                </>
              )}
            </div>
          )}

          <Box className={styles.intro}>
            {!compact && !mission.banner_image_url && <TopSecret />}
            <Box className={styles.header}>
              <Heading size={compact ? "4" : "6"} className={styles.title}>
                {mission.title}
              </Heading>
              <DifficultyBadge difficulty={mission.difficulty} />
            </Box>

            {/* What to do, in a box of its own: the one thing to remember. */}
            {!compact && (
              <Box className={styles.goal}>
                <Heading as="h2" size="4" className={styles.goalTitle}>
                  🎯 Ta mission
                </Heading>
                <Text as="p" size="4" className={styles.goalText}>
                  {mission.objective}
                </Text>
              </Box>
            )}
          </Box>
        </div>

        <Box className={styles.content}>
          {!compact && (
            <p className={styles.storyLabel}>📡 Message du QG</p>
          )}
          <Text as="p" size="4" className={styles.story}>
            {mission.story}
          </Text>

          {!compact && (
            <>
              {mission.setup_image_url && (
                <Box className={styles.setupImageContainer}>
                  <OptimizedImage
                    src={mission.setup_image_url}
                    alt="Comment installer la mission"
                    className={styles.setupImage}
                    sizes="(max-width: 768px) 100vw, 800px"
                    widths={[320, 640, 800, 1024]}
                  />
                </Box>
              )}

              {mission.constraints.length > 0 && (
                <Box className={styles.section}>
                  <Heading as="h2" size="4" className={styles.sectionTitle}>
                    📋 Les règles
                  </Heading>
                  <ul className={styles.list}>
                    {mission.constraints.map((constraint, index) => (
                      <li key={index}>
                        <Text size="4">{constraint}</Text>
                      </li>
                    ))}
                  </ul>
                </Box>
              )}

              {checklist ? (
                <SuccessChecklist
                  key={`${mission.id}:${mission.success_criteria.join("|")}`}
                  missionId={mission.id}
                  criteria={mission.success_criteria}
                />
              ) : (
                <Box className={styles.section}>
                  <Heading as="h2" size="4" className={styles.sectionTitle}>
                    ✅ C'est réussi si…
                  </Heading>
                  <ul className={styles.list}>
                    {mission.success_criteria.map((criterion, index) => (
                      <li key={index}>
                        <Text size="4">{criterion}</Text>
                      </li>
                    ))}
                  </ul>
                </Box>
              )}
            </>
          )}
        </Box>
      </Card>
    </Theme>
  );
}

/** The folder's red stamp. Decoration, so screen readers skip it. */
function TopSecret() {
  return (
    <span className={styles.classified} aria-hidden="true">
      Top secret
    </span>
  );
}

/** A paper clip holding the photo to the folder. */
function PaperClip() {
  return (
    <svg
      className={styles.clip}
      viewBox="0 0 24 64"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 14v34a6 6 0 0 0 12 0V10a8 8 0 0 0-16 0v40" />
    </svg>
  );
}
