import { useState, useEffect, useCallback } from "react";
import { Box, Button, Container, Text } from "@radix-ui/themes";
import { Link } from "react-router-dom";
import { MissionCard } from "../components/MissionCard";
import { HintsSection } from "../components/HintsSection";
import { SubmissionDialog } from "../components/SubmissionDialog";
import { FeedbackCard } from "../components/FeedbackCard";
import { Header } from "../components/Header";
import { NotificationToggle } from "../components/NotificationToggle";
import { ChangeAppUser } from "../components/NativeApp";
import { ProgressStrip } from "../components/ProgressStrip";
import { Mascot } from "../components/Mascot";
import {
  getCurrentMission,
  getMissionSubmission,
  getProgress,
  getUnreadReviews,
} from "../lib/api";
import { atelierPath } from "../lib/atelier";
import { blockCount, blocksText, readProgram } from "../editor/saved";
import {
  clearAppBadge,
  getLastSeenReviewTime,
  markReviewsAsSeen,
  onPushMessage,
  syncPushSubscription,
} from "../lib/pushNotifications";
import { useHomeAnimations } from "../hooks/useHomeAnimations";
import { useAnimationStore } from "../stores/animationStore";
import type { AnimationElements } from "../stores/animationStore";
import type {
  Mission,
  ProgressStep,
  Submission,
  SubmissionWithMission,
} from "../types";
import styles from "./Home.module.css";

// On a device that has never seen a review, only show recent ones.
const FIRST_VISIT_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

type ViewState =
  | "loading"
  | "missionReady"
  | "pendingReview"
  | "needsWork"
  | "allComplete";

/**
 * Stable callback ref that registers an element for animation on mount and
 * clears it on unmount, so the animation hook always sees what is on screen.
 *
 * Only attach it to plain DOM elements: Radix components such as `Text`
 * compose refs into a new function on every render, which would re-register
 * the element on every commit and loop forever.
 */
function useAnimatedRef(key: keyof AnimationElements) {
  const register = useAnimationStore((state) => state.register);
  return useCallback(
    (node: HTMLElement | null) => register(key, node),
    [register, key]
  );
}

export function Home() {
  const [mission, setMission] = useState<Mission | null>(null);
  const [currentSubmission, setCurrentSubmission] = useState<Submission | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [unreadReviews, setUnreadReviews] = useState<SubmissionWithMission[]>(
    []
  );
  const [progress, setProgress] = useState<ProgressStep[]>([]);

  useHomeAnimations();
  const loadingRef = useAnimatedRef("loadingState");
  const feedbackRef = useAnimatedRef("feedbackCard");
  const subtitleRef = useAnimatedRef("subtitle");
  const noMissionRef = useAnimatedRef("noMissionState");
  const progressRef = useAnimatedRef("progress");
  const actionsRef = useAnimatedRef("actions");

  const checkUnreadReviews = useCallback(async () => {
    try {
      const since =
        getLastSeenReviewTime() ??
        new Date(Date.now() - FIRST_VISIT_LOOKBACK_MS).toISOString();
      setUnreadReviews(await getUnreadReviews(since));
    } catch (err) {
      console.error("Error checking unread reviews:", err);
    }
  }, []);

  // `silent` refreshes keep the current view on screen instead of
  // flashing the loading state (e.g. right after a submission).
  const fetchMission = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      // The progress strip is a bonus: the mission shows without it.
      const [missionData, progressData] = await Promise.all([
        getCurrentMission(),
        getProgress().catch(() => null),
      ]);
      const submissionData = missionData
        ? await getMissionSubmission(missionData.id)
        : null;
      setMission(missionData);
      setCurrentSubmission(submissionData);
      if (progressData) setProgress(progressData);
    } catch {
      setError("Le robot n'arrive pas à joindre Tonton.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMission();
    checkUnreadReviews();
  }, [fetchMission, checkUnreadReviews]);

  useEffect(() => {
    syncPushSubscription();
    clearAppBadge();
  }, []);

  // Refresh when the app comes back to the foreground (e.g. after tapping a
  // notification) or when a notification arrives while it is open.
  useEffect(() => {
    const refresh = () => {
      fetchMission(true);
      checkUnreadReviews();
      clearAppBadge();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    const stopListening = onPushMessage(refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stopListening();
    };
  }, [fetchMission, checkUnreadReviews]);

  const latestUnreadReview = unreadReviews[0] ?? null;

  const handleDismissFeedback = () => {
    markReviewsAsSeen();
    setUnreadReviews([]);
  };

  const handleSubmitted = () => {
    fetchMission(true);
  };

  const computeViewState = (): ViewState => {
    if (loading) return "loading";
    if (!mission) return "allComplete";
    if (currentSubmission?.status === "pending") return "pendingReview";
    if (currentSubmission?.status === "needs_work") return "needsWork";
    return "missionReady";
  };

  const viewState = computeViewState();

  // In "needs work", keep Tonton's advice visible after the feedback card
  // has been dismissed.
  const showStandingAdvice =
    viewState === "needsWork" &&
    !!currentSubmission?.review_notes &&
    latestUnreadReview?.id !== currentSubmission.id;

  if (error) {
    return (
      <div className={styles.page}>
        <Header />
        <Container size="3" className={styles.container}>
          <Box className={styles.error} role="alert">
            <Mascot pose="noSignal" size={128} />
            <Text size="5" weight="bold">
              Oups ! {error}
            </Text>
            <Text size="3" color="gray">
              Vérifie le Wi-Fi, puis réessaie.
            </Text>
            <Button size="3" mt="2" onClick={() => fetchMission()}>
              🔄 Réessayer
            </Button>
          </Box>
        </Container>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Header />
      <Container size="3" className={styles.container}>
        {viewState === "loading" && (
          <div ref={loadingRef} className={styles.loading}>
            <Text size="5">🤖 Chargement de ta mission...</Text>
          </div>
        )}

        {viewState !== "loading" && latestUnreadReview && (
          <div
            ref={feedbackRef}
            className={styles.feedbackWrapper}
            data-testid="feedback-card"
          >
            <FeedbackCard
              submission={latestUnreadReview}
              onDismiss={handleDismissFeedback}
            />
          </div>
        )}

        {viewState !== "loading" && progress.length > 0 && (
          <div ref={progressRef} className={styles.progressWrapper}>
            <ProgressStrip steps={progress} />
          </div>
        )}

        {viewState === "allComplete" && (
          <div
            ref={noMissionRef}
            className={styles.noMission}
            data-testid="all-complete"
          >
            <Box className={styles.emptyState}>
              <Mascot pose="resting" size={144} />
              <Text size="5" weight="bold">
                Bravo, tu as fini toutes les missions !
              </Text>
              <Text size="3">
                Tonton Toto prépare la prochaine. Elle arrivera ici dès
                qu'elle sera prête.
              </Text>
              <NotificationToggle variant="kid-mission" />
              <Button
                asChild
                size="3"
                variant="soft"
                className={styles.archiveButton}
              >
                <Link to="/missions">📚 Mon carnet de missions</Link>
              </Button>
            </Box>
          </div>
        )}

        {viewState === "pendingReview" && (
          <div
            ref={noMissionRef}
            className={styles.noMission}
            data-testid="pending-review"
          >
            <Box className={styles.pendingState}>
              <Mascot pose="waiting" size={144} />
              <Text size="5" weight="bold">
                Ta mission est chez Tonton Toto
              </Text>
              <Text size="3">
                Il la regarde et te répond bientôt. Sa réponse arrivera ici.
              </Text>
              <NotificationToggle variant="kid-review" />
              <Button
                asChild
                size="3"
                variant="soft"
                className={styles.archiveButton}
              >
                <Link to="/missions">📚 Mon carnet de missions</Link>
              </Button>
            </Box>
          </div>
        )}

        {(viewState === "needsWork" || viewState === "missionReady") &&
          mission && (
            <>
              {/* The sticker strip already says "Mission 3 sur 4": the label
                  only shows when it adds something. */}
              {(viewState === "needsWork" || progress.length === 0) && (
                <div ref={subtitleRef} className={styles.subtitle}>
                  {viewState === "needsWork"
                    ? "Mission à améliorer"
                    : "Mission en cours"}
                </div>
              )}

              {showStandingAdvice && (
                <Box className={styles.standingAdvice}>
                  <Text size="2" weight="bold">
                    💬 Le conseil de Tonton Toto
                  </Text>
                  <Text as="p" size="3">
                    {currentSubmission?.review_notes}
                  </Text>
                </Box>
              )}

              <MissionCard mission={mission} animated checklist />

              <AtelierLink missionId={mission.id} />

              <HintsSection
                missionId={mission.id}
                hint1={mission.hint1}
                hint2={mission.hint2}
              />

              {/* Stays at the bottom of the screen while he reads, so the
                  button is always one tap away, and settles here at the end. */}
              <div
                ref={actionsRef}
                className={styles.actionBar}
                data-testid="action-bar"
              >
                <Button
                  size="4"
                  className={styles.submitButton}
                  onClick={() => setDialogOpen(true)}
                >
                  {viewState === "needsWork"
                    ? "🔄 Renvoyer ma mission"
                    : "🎉 J'ai terminé ma mission !"}
                </Button>

                <Button
                  asChild
                  size="4"
                  variant="soft"
                  className={styles.bookButton}
                >
                  <Link to="/missions" aria-label="Mon carnet de missions">
                    <span aria-hidden="true">📚</span>
                    <span className={styles.bookLabel} aria-hidden="true">
                      Mon carnet
                    </span>
                  </Link>
                </Button>
              </div>
            </>
          )}

        {/* Outside the views above: it stays open on its success screen
            while the page behind it switches to "waiting for review". */}
        {mission && (
          <SubmissionDialog
            missionId={mission.id}
            missionTitle={mission.title}
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            onSuccess={handleSubmitted}
          />
        )}
      </Container>
      <ChangeAppUser />
    </div>
  );
}

/**
 * The way into the atelier, under the mission: his program for it opens
 * where he left it.
 */
function AtelierLink({ missionId }: { missionId: number }) {
  const blocks = blockCount(readProgram(missionId));
  return (
    <Link
      to={atelierPath(missionId)}
      className={styles.atelierLink}
      data-testid="atelier-link"
    >
      <span className={styles.atelierIcon} aria-hidden="true">
        🧩
      </span>
      <span className={styles.atelierText}>
        <span className={styles.atelierTitle}>
          {blocks > 0 ? "Continuer mon programme" : "Programmer ma mission"}
        </span>
        <span className={styles.atelierHint}>
          {blocks > 0
            ? `${blocksText(blocks)} dans l'atelier`
            : "Les blocs du robot t'attendent dans l'atelier"}
        </span>
      </span>
      <span className={styles.atelierArrow} aria-hidden="true">
        →
      </span>
    </Link>
  );
}
