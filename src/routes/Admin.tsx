import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import {
  Box,
  Container,
  Heading,
  Text,
  Tabs,
  Card,
  Button,
  Badge,
  Flex,
  TextArea,
  Callout,
  SegmentedControl,
  AlertDialog,
} from "@radix-ui/themes";
import { Link } from "react-router-dom";
import { MissionForm } from "../components/MissionForm";
import { DifficultyBadge } from "../components/DifficultyBadge";
import { OptimizedImage } from "../components/OptimizedImage";
import { NotificationToggle } from "../components/NotificationToggle";
import { ProgramView } from "../components/ProgramView";
import { ChangeAppUser } from "../components/NativeApp";
import { useSession } from "../components/Auth";
import { logout } from "../lib/auth";
import { isVideoUrl } from "../lib/upload";
import { describePublished, describeReview } from "../lib/notificationResult";
import { errorText } from "../lib/errors";
import { loadNativeApp } from "../lib/platform";
import {
  clearAppBadge,
  onPushMessage,
  syncPushSubscription,
} from "../lib/pushNotifications";
import {
  getSubmissions,
  reviewSubmission,
  getAllMissions,
  deleteMission,
  getPushDevices,
  reorderMissions,
  updateMission,
} from "../lib/api";
import type {
  MissionWithSubmissions,
  PushDevices,
  SubmissionStatus,
  SubmissionWithMission,
} from "../types";
import type { MissionDraft } from "../missions/types";
import styles from "./Admin.module.css";

// The ready-made missions are only needed here: load them with the tab.
const MissionIdeas = lazy(() =>
  import("../components/MissionIdeas").then((m) => ({
    default: m.MissionIdeas,
  }))
);

interface Notice {
  ok: boolean;
  text: string;
}

function hintsText(count: number): string {
  if (count === 0) return "💡 Sans indice";
  return count === 1 ? "💡 1 indice utilisé" : `💡 ${count} indices utilisés`;
}

/** What "Supprimer" takes away with the mission. */
function deleteWarning(sent: number): string {
  if (sent === 0) return "Elle sera effacée pour de bon.";
  return sent === 1
    ? "Elle sera effacée pour de bon, avec l'envoi de ton neveu."
    : `Elle sera effacée pour de bon, avec les ${sent} envois de ton neveu.`;
}

function devices(count: number): string {
  return `${count} appareil${count > 1 ? "s" : ""}`;
}

/** A video or photo he sent, as big as the column allows. */
function SubmissionMedia({ url, label }: { url: string; label: string }) {
  return (
    <Box>
      <Text as="p" size="2" mb="2" weight="bold">
        {label}
      </Text>
      {isVideoUrl(url) ? (
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          className={styles.media}
        />
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <OptimizedImage
            src={url}
            alt={label}
            className={styles.media}
            sizes="(min-width: 900px) 560px, 100vw"
            widths={[400, 800, 1200]}
            quality={80}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </a>
      )}
      <Text size="1">
        <a href={url} target="_blank" rel="noopener noreferrer">
          🔗 Ouvrir en grand
        </a>
      </Text>
    </Box>
  );
}

export function Admin() {
  const { session, refresh } = useSession();
  const [submissions, setSubmissions] = useState<SubmissionWithMission[]>([]);
  const [missions, setMissions] = useState<MissionWithSubmissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState("submissions");
  // null: show what needs a review when there is something to review.
  const [filter, setFilter] = useState<"pending" | "all" | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  // Result of the last action on a submission or a mission, shown on its card.
  const [notices, setNotices] = useState<Record<number, Notice>>({});
  const [missionNotices, setMissionNotices] = useState<Record<number, Notice>>(
    {}
  );
  const [pushDevices, setPushDevices] = useState<PushDevices | null>(null);
  const [editingMission, setEditingMission] =
    useState<MissionWithSubmissions | null>(null);
  // An idea picked to fill the new mission form.
  const [idea, setIdea] = useState<MissionDraft | null>(null);
  const [moving, setMoving] = useState(false);
  // The mission waiting for "Supprimer" to be confirmed.
  const [missionToDelete, setMissionToDelete] =
    useState<MissionWithSubmissions | null>(null);

  // `silent` refreshes keep the lists (and the scroll position) on screen.
  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [submissionsData, missionsData] = await Promise.all([
        getSubmissions(),
        getAllMissions({ drafts: true }),
      ]);
      setSubmissions(submissionsData);
      setMissions(missionsData);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
    getPushDevices().then(setPushDevices, () => setPushDevices(null));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    syncPushSubscription();
    clearAppBadge();
  }, []);

  // In the apps, dark status bar icons over this light page, even when it
  // reloads after his dark screens had turned them light.
  useEffect(() => {
    loadNativeApp()?.then((app) => app.setSystemBarsFor("light"));
  }, []);

  // New submissions show up when a notification arrives or when Thomas
  // comes back to the app.
  useEffect(() => {
    const refresh = () => {
      fetchData(true);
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
  }, [fetchData]);

  const handleReview = async (
    submission: SubmissionWithMission,
    status: SubmissionStatus
  ) => {
    const id = submission.id;
    try {
      const reviewed = await reviewSubmission(id, {
        status,
        // Left out when untouched, so the saved message is kept.
        review_notes: reviewNotes[id],
      });
      setNotices((all) => ({
        ...all,
        [id]: { ok: true, text: describeReview(reviewed.notification) },
      }));
      // Show the saved answer right away, then drop the local draft.
      setSubmissions((all) =>
        all.map((s) => (s.id === id ? { ...s, ...reviewed } : s))
      );
      setReviewNotes((all) => {
        const rest = { ...all };
        delete rest[id];
        return rest;
      });
      await fetchData(true);
    } catch (err) {
      setNotices((all) => ({
        ...all,
        [id]: { ok: false, text: `Impossible d'enregistrer : ${errorText(err)}` },
      }));
    }
  };

  // Missions come in Thomas's order. The ones to come stay in it; the
  // ones the nephew succeeded show last first.
  const isApproved = (mission: MissionWithSubmissions) =>
    mission.submissions.some((s) => s.status === "approved");
  const upcomingMissions = missions.filter((mission) => !isApproved(mission));
  const doneMissions = missions.filter(isApproved).reverse();
  // The mission next to `mission` in the ones to come, up (-1) or down (1).
  const neighbor = (mission: MissionWithSubmissions, step: -1 | 1) =>
    upcomingMissions[upcomingMissions.indexOf(mission) + step];

  const showMissionNotice = (id: number, notice: Notice | null) =>
    setMissionNotices((all) => {
      const rest = { ...all };
      if (notice) rest[id] = notice;
      else delete rest[id];
      return rest;
    });

  const handleDeleteMission = async (id: number) => {
    try {
      await deleteMission(id);
      await fetchData(true);
    } catch (err) {
      showMissionNotice(id, {
        ok: false,
        text: `Impossible de supprimer : ${errorText(err)}`,
      });
    }
  };

  const handlePublish = async (mission: MissionWithSubmissions) => {
    try {
      const saved = await updateMission(mission.id, {
        is_draft: false,
        notify_kid: true,
      });
      showMissionNotice(mission.id, { ok: true, text: describePublished(saved) });
      await fetchData(true);
    } catch (err) {
      showMissionNotice(mission.id, {
        ok: false,
        text: `Impossible de publier : ${errorText(err)}`,
      });
    }
  };

  // Swaps a mission with the next one up (-1) or down (1) in the list of
  // missions to come, then saves the whole order.
  const handleMove = async (mission: MissionWithSubmissions, step: -1 | 1) => {
    const other = neighbor(mission, step);
    if (!other) return;
    const order = missions.map((m) => m.id);
    const from = order.indexOf(mission.id);
    const to = order.indexOf(other.id);
    [order[from], order[to]] = [order[to], order[from]];

    setMoving(true);
    showMissionNotice(mission.id, null);
    // Show the new order right away; the server says which one is current.
    setMissions((all) =>
      order.map((id) => all.find((m) => m.id === id) as MissionWithSubmissions)
    );
    try {
      await reorderMissions(order);
    } catch (err) {
      showMissionNotice(mission.id, {
        ok: false,
        text: `Impossible de déplacer la mission : ${errorText(err)}`,
      });
    }
    await fetchData(true);
    setMoving(false);
  };

  const handleEditMission = (mission: MissionWithSubmissions) => {
    setEditingMission(mission);
  };

  const handleEditSuccess = async () => {
    setEditingMission(null);
    await fetchData(true);
  };

  const handleCancelEdit = () => {
    setEditingMission(null);
  };

  // Waiting for a review first (oldest first), then the rest (newest first).
  const pendingSubmissions = submissions
    .filter((s) => s.status === "pending")
    .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  const pendingCount = pendingSubmissions.length;
  const shownFilter = filter ?? (pendingCount > 0 ? "pending" : "all");
  const shownSubmissions =
    shownFilter === "pending"
      ? pendingSubmissions
      : [
          ...pendingSubmissions,
          ...submissions.filter((s) => s.status !== "pending"),
        ];

  const renderMission = (
    mission: MissionWithSubmissions,
    upcoming: boolean
  ) => {
    const notice = missionNotices[mission.id];
    return (
      <Card key={mission.id} className={styles.missionCard}>
        <Flex justify="between" align="start" gap="3" wrap="wrap">
          <Box style={{ flex: 1, minWidth: "12rem" }}>
            <Flex align="center" gap="2" mb="2" wrap="wrap">
              <Text size="1" color="gray">
                #{mission.id}
              </Text>
              <DifficultyBadge difficulty={mission.difficulty} />
              {mission.is_current && (
                <Badge color="cyan" size="1">
                  🎯 En cours
                </Badge>
              )}
              {mission.is_draft && (
                <Badge color="amber" size="1">
                  📝 Brouillon
                </Badge>
              )}
              {isApproved(mission) && (
                <Badge color="green" size="1">
                  🎉 Réussie
                </Badge>
              )}
              {mission.submissions.length > 0 && (
                <Badge color="gray" size="1">
                  {mission.submissions.length} soumission
                  {mission.submissions.length > 1 ? "s" : ""}
                </Badge>
              )}
            </Flex>
            <Heading size="4" className={styles.missionTitle}>
              {mission.title}
            </Heading>
            <Text size="2" color="gray">
              {mission.objective}
            </Text>
            <Text size="1" color="gray" mt="2" style={{ display: "block" }}>
              Créée le{" "}
              {new Date(mission.created_at).toLocaleDateString("fr-FR")}
            </Text>
          </Box>
          <Flex gap="2" wrap="wrap" justify="end">
            {upcoming && upcomingMissions.length > 1 && (
              <>
                <Button
                  variant="soft"
                  color="gray"
                  size="1"
                  aria-label={`Monter « ${mission.title} »`}
                  disabled={moving || !neighbor(mission, -1)}
                  onClick={() => handleMove(mission, -1)}
                >
                  ⬆️
                </Button>
                <Button
                  variant="soft"
                  color="gray"
                  size="1"
                  aria-label={`Descendre « ${mission.title} »`}
                  disabled={moving || !neighbor(mission, 1)}
                  onClick={() => handleMove(mission, 1)}
                >
                  ⬇️
                </Button>
              </>
            )}
            {mission.is_draft && (
              <Button
                color="green"
                size="1"
                onClick={() => handlePublish(mission)}
              >
                🚀 Publier
              </Button>
            )}
            <Button
              variant="soft"
              color="blue"
              size="1"
              onClick={() => handleEditMission(mission)}
            >
              ✏️ Modifier
            </Button>
            <Button
              variant="soft"
              color="red"
              size="1"
              onClick={() => setMissionToDelete(mission)}
            >
              🗑️ Supprimer
            </Button>
          </Flex>
        </Flex>
        {notice && (
          <Text
            as="p"
            size="2"
            mt="2"
            color={notice.ok ? "green" : "red"}
            role={notice.ok ? "status" : "alert"}
          >
            {notice.text}
          </Text>
        )}
      </Card>
    );
  };

  const getStatusBadge = (status: SubmissionStatus) => {
    switch (status) {
      case "approved":
        return <Badge color="green">🎉 Validée</Badge>;
      case "needs_work":
        return <Badge color="orange">💪 À retravailler</Badge>;
      default:
        return <Badge color="gray">⏳ À valider</Badge>;
    }
  };

  return (
    <Container size="4" className={styles.container}>
      <Flex justify="between" align="center" gap="3" wrap="wrap">
        <Link to="/" className={styles.backLink}>
          ← Retour à la mission en cours
        </Link>
        {session.role !== null && (
          <Button
            variant="ghost"
            color="gray"
            size="1"
            onClick={async () => {
              await logout();
              await refresh();
            }}
          >
            Se déconnecter
          </Button>
        )}
      </Flex>

      <Heading size="7" className={styles.title}>
        🔧 Administration
      </Heading>

      {/* Once both sides get notifications, the settings fold to one line
          and the reviews come first. */}
      {pushDevices && pushDevices.admin > 0 && pushDevices.kid > 0 ? (
        <details className={styles.notificationsFold}>
          <summary>
            🔔 Notifications prêtes : toi sur {devices(pushDevices.admin)},
            ton neveu sur {devices(pushDevices.kid)}.
          </summary>
          <Box mt="3">
            <NotificationToggle variant="admin" />
          </Box>
        </details>
      ) : (
        <Card className={styles.notificationsCard} mb="4">
          <Heading size="3" mb="2">
            🔔 Notifications
          </Heading>
          <NotificationToggle variant="admin" />
          {pushDevices && (
            <Text as="p" size="2" color="gray" mt="2">
              {pushDevices.kid > 0
                ? `📱 Ton neveu reçoit les notifications sur ${devices(pushDevices.kid)}.`
                : "📱 Ton neveu n'a pas encore activé les notifications : il verra tes réponses en ouvrant l'app."}
            </Text>
          )}
        </Card>
      )}

      {loadError && (
        <Callout.Root color="red" mb="4" role="alert">
          <Callout.Text>
            Impossible de charger les missions : {loadError}{" "}
            <Button size="1" variant="soft" ml="2" onClick={() => fetchData()}>
              🔄 Réessayer
            </Button>
          </Callout.Text>
        </Callout.Root>
      )}

      <Tabs.Root value={tab} onValueChange={setTab}>
        <Tabs.List className={styles.tabsList}>
          <Tabs.Trigger value="new" className={styles.tabTrigger}>
            ✨ Nouvelle mission
          </Tabs.Trigger>
          <Tabs.Trigger value="missions" className={styles.tabTrigger}>
            📋 Missions ({missions.length})
          </Tabs.Trigger>
          <Tabs.Trigger value="submissions" className={styles.tabTrigger}>
            📝 Soumissions
            {pendingCount > 0 && (
              <Badge color="red" size="1" ml="2">
                {pendingCount}
              </Badge>
            )}
          </Tabs.Trigger>
        </Tabs.List>

        <Box pt="4">
          <Tabs.Content value="new">
            <Suspense
              fallback={<Text color="gray">Chargement des idées…</Text>}
            >
              <MissionIdeas missions={missions} onUse={setIdea} />
            </Suspense>
            <MissionForm
              prefill={idea}
              onSuccess={() => {
                // Created: coming back to this tab starts from an empty form.
                setIdea(null);
                fetchData(true);
              }}
            />
          </Tabs.Content>

          <Tabs.Content value="missions">
            {editingMission ? (
              <MissionForm
                mission={editingMission}
                onSuccess={handleEditSuccess}
                onCancel={handleCancelEdit}
              />
            ) : loading ? (
              <Text>Chargement...</Text>
            ) : missions.length === 0 ? (
              <Box className={styles.emptyState}>
                <Text>Aucune mission créée.</Text>
              </Box>
            ) : (
              <>
                <Heading as="h2" size="4" mb="1">
                  🗺️ Prochaines missions
                </Heading>
                <Text as="p" size="2" color="gray" mb="3">
                  Ton neveu les fait dans cet ordre, en sautant les brouillons.
                  Les flèches changent l'ordre.
                </Text>
                {upcomingMissions.length === 0 ? (
                  <Box className={styles.emptyState} mb="5">
                    <Text>
                      🎉 Ton neveu a réussi toutes ses missions. Crée la suivante
                      dans « Nouvelle mission ».
                    </Text>
                  </Box>
                ) : (
                  <Box className={styles.missionsList} mb="5">
                    {upcomingMissions.map((mission) =>
                      renderMission(mission, true)
                    )}
                  </Box>
                )}

                {doneMissions.length > 0 && (
                  <>
                    <Heading as="h2" size="4" mb="3">
                      🎉 Missions réussies ({doneMissions.length})
                    </Heading>
                    <Box className={styles.missionsList}>
                      {doneMissions.map((mission) =>
                        renderMission(mission, false)
                      )}
                    </Box>
                  </>
                )}
              </>
            )}
          </Tabs.Content>

          <Tabs.Content value="submissions">
            {!loading && submissions.length > 0 && (
              <SegmentedControl.Root
                value={shownFilter}
                onValueChange={(value) => setFilter(value as "pending" | "all")}
                mb="4"
              >
                <SegmentedControl.Item value="pending">
                  ⏳ À valider ({pendingCount})
                </SegmentedControl.Item>
                <SegmentedControl.Item value="all">
                  Toutes ({submissions.length})
                </SegmentedControl.Item>
              </SegmentedControl.Root>
            )}
            {loading ? (
              <Text>Chargement...</Text>
            ) : submissions.length === 0 ? (
              <Box className={styles.emptyState}>
                <Text>Aucune soumission.</Text>
              </Box>
            ) : shownSubmissions.length === 0 ? (
              <Box className={styles.emptyState}>
                <Text>🎉 Rien à valider pour l'instant.</Text>
              </Box>
            ) : (
              <Box className={styles.submissionsList}>
                {shownSubmissions.map((submission) => (
                  <Card
                    key={submission.id}
                    className={`${styles.submissionCard} ${
                      submission.status === "approved"
                        ? styles.approved
                        : submission.status === "needs_work"
                        ? styles.needsWork
                        : styles.pending
                    }`}
                  >
                    <Flex justify="between" align="start" gap="3" mb="3">
                      <Box>
                        <Heading size="3" className={styles.submissionTitle}>
                          {submission.mission_title}
                        </Heading>
                        <Text size="2" color="gray">
                          Envoyée le{" "}
                          {new Date(submission.submitted_at).toLocaleDateString(
                            "fr-FR",
                            {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            }
                          )}
                        </Text>
                        {typeof submission.hints_used === "number" && (
                          <Text as="p" size="2" mt="1">
                            {hintsText(submission.hints_used)}
                          </Text>
                        )}
                      </Box>
                      {getStatusBadge(submission.status)}
                    </Flex>

                    {/* On a computer: the video and the program big on the
                        left, what he wrote and the answer on the right. */}
                    <div
                      className={`${styles.reviewLayout} ${
                        submission.media_url ||
                        submission.media_url_2 ||
                        submission.program
                          ? styles.withMedia
                          : ""
                      }`}
                    >
                      <Box className={styles.submissionContent}>
                        <Text as="p" size="2" mb="2">
                          <strong>Ce qui s'est passé :</strong>
                        </Text>
                        <Text as="p" size="2" className={styles.submissionText}>
                          {submission.what_happened}
                        </Text>

                        {submission.what_was_hard && (
                          <>
                            <Text as="p" size="2" mb="2" mt="3">
                              <strong>Ce qui était difficile :</strong>
                            </Text>
                            <Text
                              as="p"
                              size="2"
                              className={styles.submissionText}
                            >
                              {submission.what_was_hard}
                            </Text>
                          </>
                        )}
                      </Box>

                      {(submission.media_url ||
                        submission.media_url_2 ||
                        submission.program) && (
                        <Box className={styles.mediaColumn}>
                          {submission.media_url && (
                            <SubmissionMedia
                              url={submission.media_url}
                              label="🤖 Vidéo du robot"
                            />
                          )}
                          {submission.program && (
                            <ProgramView
                              program={submission.program}
                              label="🧩 Programme de l'atelier"
                            />
                          )}
                          {submission.media_url_2 && (
                            <SubmissionMedia
                              url={submission.media_url_2}
                              label="💻 Capture du programme"
                            />
                          )}
                        </Box>
                      )}

                      <Box className={styles.reviewSection}>
                        <Text
                          as="label"
                          htmlFor={`review-${submission.id}`}
                          size="2"
                          weight="bold"
                          className={styles.label}
                        >
                          Message pour ton neveu :
                        </Text>
                        <TextArea
                          id={`review-${submission.id}`}
                          placeholder="Écris un message encourageant..."
                          value={
                            reviewNotes[submission.id] ??
                            submission.review_notes ??
                            ""
                          }
                          onChange={(e) =>
                            setReviewNotes({
                              ...reviewNotes,
                              [submission.id]: e.target.value,
                            })
                          }
                          rows={3}
                          className={styles.reviewTextarea}
                        />
                        <Flex gap="2" mt="3" wrap="wrap">
                          {submission.status !== "approved" && (
                            <Button
                              color="green"
                              onClick={() =>
                                handleReview(submission, "approved")
                              }
                            >
                              🎉 Valider
                            </Button>
                          )}
                          {submission.status !== "needs_work" && (
                            <Button
                              color="orange"
                              variant={
                                submission.status === "pending"
                                  ? "solid"
                                  : "soft"
                              }
                              onClick={() =>
                                handleReview(submission, "needs_work")
                              }
                            >
                              💪 À retravailler
                            </Button>
                          )}
                          {submission.status !== "pending" && (
                            <Button
                              variant="soft"
                              onClick={() =>
                                handleReview(submission, "pending")
                              }
                            >
                              ↩ Remettre à valider
                            </Button>
                          )}
                          <Button
                            variant="soft"
                            onClick={() =>
                              handleReview(submission, submission.status)
                            }
                          >
                            💾 Sauvegarder le message
                          </Button>
                        </Flex>
                        {notices[submission.id] && (
                          <Text
                            as="p"
                            size="2"
                            mt="2"
                            color={notices[submission.id].ok ? "green" : "red"}
                            role={notices[submission.id].ok ? "status" : "alert"}
                          >
                            {notices[submission.id].text}
                          </Text>
                        )}
                      </Box>
                    </div>
                  </Card>
                ))}
              </Box>
            )}
          </Tabs.Content>
        </Box>
      </Tabs.Root>

      <AlertDialog.Root
        open={missionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setMissionToDelete(null);
        }}
      >
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>
            Supprimer « {missionToDelete?.title} » ?
          </AlertDialog.Title>
          <AlertDialog.Description size="2">
            {deleteWarning(missionToDelete?.submissions.length ?? 0)}
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">
                Annuler
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button
                color="red"
                onClick={() => {
                  if (missionToDelete) handleDeleteMission(missionToDelete.id);
                }}
              >
                🗑️ Supprimer
              </Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
      <ChangeAppUser />
    </Container>
  );
}
