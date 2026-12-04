import { useState, useEffect, useCallback } from "react";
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
} from "@radix-ui/themes";
import { Link } from "react-router-dom";
import { MissionForm } from "../components/MissionForm";
import { DifficultyBadge } from "../components/DifficultyBadge";
import { OptimizedImage } from "../components/OptimizedImage";
import { NotificationToggle } from "../components/NotificationToggle";
import { useSession } from "../components/Auth";
import { logout } from "../lib/auth";
import { isVideoUrl } from "../lib/upload";
import { describeReview } from "../lib/notificationResult";
import { errorText } from "../lib/errors";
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
} from "../lib/api";
import type {
  MissionWithSubmissions,
  Mission,
  PushDevices,
  SubmissionStatus,
  SubmissionWithMission,
} from "../types";
import styles from "./Admin.module.css";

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
  const [notices, setNotices] = useState<
    Record<number, { ok: boolean; text: string }>
  >({});
  const [missionErrors, setMissionErrors] = useState<Record<number, string>>(
    {}
  );
  const [pushDevices, setPushDevices] = useState<PushDevices | null>(null);
  const [editingMission, setEditingMission] = useState<Mission | null>(null);

  // `silent` refreshes keep the lists (and the scroll position) on screen.
  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [submissionsData, missionsData] = await Promise.all([
        getSubmissions(),
        getAllMissions(),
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

  const handleDeleteMission = async (id: number) => {
    if (!confirm("Supprimer cette mission et toutes ses soumissions ?")) return;
    try {
      await deleteMission(id);
      await fetchData(true);
    } catch (err) {
      setMissionErrors((all) => ({
        ...all,
        [id]: `Impossible de supprimer : ${errorText(err)}`,
      }));
    }
  };

  const handleEditMission = (mission: Mission) => {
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

  // The mission the nephew sees: the oldest one without an approved
  // submission (same rule as the server).
  const isApproved = (mission: MissionWithSubmissions) =>
    mission.submissions.some((s) => s.status === "approved");
  const currentMissionId = [...missions]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
    .find((mission) => !isApproved(mission))?.id;

  const getStatusBadge = (status: SubmissionStatus) => {
    switch (status) {
      case "approved":
        return <Badge color="green">✓ Validé</Badge>;
      case "needs_work":
        return <Badge color="orange">💪 À retravailler</Badge>;
      default:
        return <Badge color="gray">⏳ En attente</Badge>;
    }
  };

  return (
    <Container size="4" className={styles.container}>
      <Flex justify="between" align="center" gap="3" wrap="wrap">
        <Link to="/" className={styles.backLink}>
          ← Retour à la mission en cours
        </Link>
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
      </Flex>

      <Heading size="7" className={styles.title}>
        🔧 Administration
      </Heading>

      <Card className={styles.notificationsCard} mb="4">
        <Heading size="3" mb="2">
          🔔 Notifications
        </Heading>
        <NotificationToggle variant="admin" />
        {pushDevices && (
          <Text as="p" size="2" color="gray" mt="2">
            {pushDevices.kid > 0
              ? `📱 Ton neveu reçoit les notifications sur ${pushDevices.kid} appareil${pushDevices.kid > 1 ? "s" : ""}.`
              : "📱 Ton neveu n'a pas encore activé les notifications : il verra tes réponses en ouvrant l'app."}
          </Text>
        )}
      </Card>

      {!session.familyCodeRequired && (
        <Callout.Root color="orange" mb="4">
          <Callout.Text>
            Le côté enfant n'est pas protégé : toute personne qui a le lien
            peut voir les missions et les vidéos. Ajoute la variable{" "}
            <code>FAMILY_CODE</code> dans Netlify pour demander un code secret.
          </Callout.Text>
        </Callout.Root>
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
            <MissionForm onSuccess={() => fetchData(true)} />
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
              <Box className={styles.missionsList}>
                {missions.map((mission) => (
                  <Card key={mission.id} className={styles.missionCard}>
                    <Flex justify="between" align="start" gap="3">
                      <Box style={{ flex: 1 }}>
                        <Flex align="center" gap="2" mb="2">
                          <Text size="1" color="gray">
                            #{mission.id}
                          </Text>
                          <DifficultyBadge difficulty={mission.difficulty} />
                          {mission.id === currentMissionId && (
                            <Badge color="cyan" size="1">
                              🎯 En cours
                            </Badge>
                          )}
                          {isApproved(mission) && (
                            <Badge color="green" size="1">
                              ✅ Validée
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
                        <Text
                          size="1"
                          color="gray"
                          mt="2"
                          style={{ display: "block" }}
                        >
                          Créée le{" "}
                          {new Date(mission.created_at).toLocaleDateString(
                            "fr-FR"
                          )}
                        </Text>
                      </Box>
                      <Flex gap="2">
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
                          onClick={() => handleDeleteMission(mission.id)}
                        >
                          🗑️ Supprimer
                        </Button>
                      </Flex>
                    </Flex>
                    {missionErrors[mission.id] && (
                      <Text as="p" size="2" color="red" mt="2" role="alert">
                        {missionErrors[mission.id]}
                      </Text>
                    )}
                  </Card>
                ))}
              </Box>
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
                    <Flex justify="between" align="start" mb="3">
                      <Box>
                        <Heading size="3" className={styles.submissionTitle}>
                          {submission.mission_title}
                        </Heading>
                        <Text size="2" color="gray">
                          Soumis le{" "}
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
                      </Box>
                      {getStatusBadge(submission.status)}
                    </Flex>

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
                            <strong>Difficultés :</strong>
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

                      {(submission.media_url || submission.media_url_2) && (
                        <Box mt="3" className={styles.mediaSection}>
                          {submission.media_url && (
                            <Box mb="3">
                              <Text as="p" size="2" mb="2">
                                <strong>🤖 Vidéo du robot :</strong>
                              </Text>
                              {isVideoUrl(submission.media_url) ? (
                                <video
                                  src={submission.media_url}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className={styles.videoPreview}
                                />
                              ) : (
                                <a
                                  href={submission.media_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <OptimizedImage
                                    src={submission.media_url}
                                    alt="Vidéo du robot"
                                    className={styles.mediaPreview}
                                    sizes="300px"
                                    widths={[300, 600]}
                                    quality={80}
                                    onError={(e) => {
                                      (
                                        e.target as HTMLImageElement
                                      ).style.display = "none";
                                    }}
                                  />
                                </a>
                              )}
                              <Text size="1">
                                <a
                                  href={submission.media_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  🔗 Ouvrir en grand
                                </a>
                              </Text>
                            </Box>
                          )}

                          {submission.media_url_2 && (
                            <Box>
                              <Text as="p" size="2" mb="2">
                                <strong>💻 Capture du programme :</strong>
                              </Text>
                              {isVideoUrl(submission.media_url_2) ? (
                                <video
                                  src={submission.media_url_2}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className={styles.videoPreview}
                                />
                              ) : (
                                <a
                                  href={submission.media_url_2}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <OptimizedImage
                                    src={submission.media_url_2}
                                    alt="Capture du programme"
                                    className={styles.mediaPreview}
                                    sizes="300px"
                                    widths={[300, 600]}
                                    quality={80}
                                    onError={(e) => {
                                      (
                                        e.target as HTMLImageElement
                                      ).style.display = "none";
                                    }}
                                  />
                                </a>
                              )}
                              <Text size="1">
                                <a
                                  href={submission.media_url_2}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  🔗 Ouvrir en grand
                                </a>
                              </Text>
                            </Box>
                          )}
                        </Box>
                      )}
                    </Box>

                    <Box className={styles.reviewSection}>
                      <Text
                        as="label"
                        size="2"
                        weight="bold"
                        className={styles.label}
                      >
                        Message pour ton neveu :
                      </Text>
                      <TextArea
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
                        rows={2}
                        className={styles.reviewTextarea}
                      />
                      <Flex gap="2" mt="3" wrap="wrap">
                        {submission.status === "pending" && (
                          <>
                            <Button
                              color="green"
                              onClick={() =>
                                handleReview(submission, "approved")
                              }
                            >
                              🎉 Approuver
                            </Button>
                            <Button
                              color="orange"
                              onClick={() =>
                                handleReview(submission, "needs_work")
                              }
                            >
                              💪 À retravailler
                            </Button>
                          </>
                        )}
                        {submission.status === "approved" && (
                          <>
                            <Button
                              variant="soft"
                              color="orange"
                              onClick={() =>
                                handleReview(submission, "needs_work")
                              }
                            >
                              💪 Changer en "À retravailler"
                            </Button>
                            <Button
                              variant="soft"
                              onClick={() =>
                                handleReview(submission, "pending")
                              }
                            >
                              ↩ Remettre en attente
                            </Button>
                          </>
                        )}
                        {submission.status === "needs_work" && (
                          <>
                            <Button
                              color="green"
                              onClick={() =>
                                handleReview(submission, "approved")
                              }
                            >
                              🎉 Approuver
                            </Button>
                            <Button
                              variant="soft"
                              onClick={() =>
                                handleReview(submission, "pending")
                              }
                            >
                              ↩ Remettre en attente
                            </Button>
                          </>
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
                  </Card>
                ))}
              </Box>
            )}
          </Tabs.Content>
        </Box>
      </Tabs.Root>
    </Container>
  );
}
