import { useState, useEffect } from 'react';
import { Box, Container, Heading, Text, Card, Badge, Flex, Separator } from '@radix-ui/themes';
import { Link } from 'react-router-dom';
import { MissionCard } from '../components/MissionCard';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { OptimizedImage } from '../components/OptimizedImage';
import { ProgramView } from '../components/ProgramView';
import { getAllMissions } from '../lib/api';
import { stickerFor } from '../lib/stickers';
import { isVideoUrl } from '../lib/upload';
import type { MissionWithSubmissions, SubmissionStatus } from '../types';
import styles from './Archives.module.css';

/** A photo or video he sent, shown in the page. */
function SubmissionMedia({ url, label }: { url: string; label: string }) {
  return (
    <Box className={styles.mediaItem}>
      <Text as="p" size="2" weight="bold" mb="1">
        {label}
      </Text>
      {isVideoUrl(url) ? (
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          aria-label={label}
          className={styles.media}
        />
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <OptimizedImage
            src={url}
            alt={label}
            className={styles.media}
            sizes="(max-width: 640px) 90vw, 400px"
            widths={[320, 640, 800]}
            quality={80}
          />
        </a>
      )}
    </Box>
  );
}

function latestSubmission<T extends { submitted_at: string }>(submissions: T[]): T {
  return submissions.reduce((latest, s) =>
    s.submitted_at > latest.submitted_at ? s : latest,
  );
}

function getStatusBadge(status: SubmissionStatus) {
  switch (status) {
    case 'approved':
      return <Badge color="green" size="1">🎉 Validée</Badge>;
    case 'needs_work':
      return <Badge color="orange" size="1">💪 À retravailler</Badge>;
    default:
      return <Badge color="gray" size="1">⏳ À valider</Badge>;
  }
}

export function Archives() {
  const [missions, setMissions] = useState<MissionWithSubmissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedMission, setExpandedMission] = useState<number | null>(null);

  useEffect(() => {
    const fetchMissions = async () => {
      try {
        setLoading(true);
        // In Thomas's order, the order he does them in.
        setMissions(await getAllMissions());
      } catch {
        setError('Impossible de charger les missions');
      } finally {
        setLoading(false);
      }
    };
    fetchMissions();
  }, []);

  if (loading) {
    return (
      <Container size="3" className={styles.container}>
        <Box className={styles.loading}>
          <Text size="5">📚 Chargement des archives...</Text>
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container size="3" className={styles.container}>
        <Box className={styles.error}>
          <Text size="5" color="red">{error}</Text>
        </Box>
      </Container>
    );
  }

  // Check if any submission in a mission is approved
  const hasApprovedSubmission = (submissions: MissionWithSubmissions['submissions']) =>
    submissions.some(s => s.status === 'approved');

  const doneMissions = missions.filter((m) => hasApprovedSubmission(m.submissions));
  // The missions he has reached, latest first. The next ones stay a surprise.
  const reachedMissions = missions
    .filter(
      (m) =>
        m.is_current ||
        m.submissions.length > 0
    )
    .reverse();
  const lockedCount = missions.length - reachedMissions.length;

  return (
    <Container size="3" className={styles.container}>
      <Link to="/" className={styles.backLink}>
        ← Retour à la mission en cours
      </Link>

      <Heading size="7" className={styles.title}>
        📚 Mon carnet de missions
      </Heading>

      <Text className={styles.subtitle}>
        {doneMissions.length} mission{doneMissions.length > 1 ? 's' : ''} réussie
        {doneMissions.length > 1 ? 's' : ''} sur {missions.length}
      </Text>

      <section className={styles.collection} aria-labelledby="collection-title">
        <h2 id="collection-title" className={styles.collectionTitle}>
          🎒 Ma collection d'autocollants
        </h2>
        {doneMissions.length === 0 ? (
          <p className={styles.collectionEmpty}>
            Réussis ta première mission pour gagner ton premier autocollant&nbsp;!
          </p>
        ) : (
          <ul className={styles.stickers}>
            {doneMissions.map((m) => (
              <li key={m.id} className={styles.sticker} title={m.title} aria-label={m.title}>
                <span aria-hidden="true">{stickerFor(m.id)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {missions.length === 0 ? (
        <Box className={styles.emptyState}>
          <Text size="4">Aucune mission pour le moment.</Text>
        </Box>
      ) : (
        <Box className={styles.missionsList}>
          {reachedMissions.map((mission) => (
            <Card
              key={mission.id}
              className={`${styles.missionItem} ${hasApprovedSubmission(mission.submissions) ? styles.completed : ''}`}
              onClick={() => setExpandedMission(expandedMission === mission.id ? null : mission.id)}
            >
              <Flex justify="between" align="start" gap="3">
                <Box className={styles.missionInfo}>
                  <Flex align="center" gap="2" mb="2">
                    {hasApprovedSubmission(mission.submissions) ? (
                      <Badge color="green" size="1">
                        🎉 Réussie <span aria-hidden="true">{stickerFor(mission.id)}</span>
                      </Badge>
                    ) : mission.is_current ? (
                      <Badge color="cyan" size="1">🎯 En cours</Badge>
                    ) : mission.submissions.length > 0 ? (
                      // Same words as Tonton's side: where the last one is at.
                      getStatusBadge(latestSubmission(mission.submissions).status)
                    ) : null}
                  </Flex>
                  <Heading size="4" className={styles.missionTitle}>
                    {mission.title}
                  </Heading>
                  <Text size="2" color="gray" className={styles.missionDate}>
                    {new Date(mission.created_at).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                </Box>
                <DifficultyBadge difficulty={mission.difficulty} />
              </Flex>

              {expandedMission === mission.id && (
                // Videos and links inside don't fold the card.
                <Box
                  className={styles.expandedContent}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Separator size="4" my="3" />

                  <MissionCard mission={mission} compact />

                  {mission.submissions.length > 0 && (
                    <Box className={styles.submissionsSection}>
                      <Heading size="3" className={styles.submissionsTitle}>
                        📝 Mes soumissions
                      </Heading>
                      {mission.submissions.map((submission) => (
                        <Card key={submission.id} className={styles.submissionCard}>
                          <Flex justify="between" align="start" mb="2">
                            <Text size="2" color="gray">
                              {new Date(submission.submitted_at).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Text>
                            {getStatusBadge(submission.status)}
                          </Flex>

                          <Text as="p" size="2" className={styles.submissionText}>
                            <strong>Ce qui s'est passé :</strong> {submission.what_happened}
                          </Text>

                          {submission.what_was_hard && (
                            <Text as="p" size="2" className={styles.submissionText}>
                              <strong>Difficultés :</strong> {submission.what_was_hard}
                            </Text>
                          )}

                          {(submission.media_url ||
                            submission.media_url_2 ||
                            submission.program) && (
                            <Box className={styles.mediaPreview}>
                              {submission.media_url && (
                                <SubmissionMedia
                                  url={submission.media_url}
                                  label="🤖 Vidéo du robot"
                                />
                              )}
                              {submission.program && (
                                <Box className={styles.mediaItem}>
                                  <ProgramView
                                    program={submission.program}
                                    label="🧩 Mon programme"
                                  />
                                </Box>
                              )}
                              {submission.media_url_2 && (
                                <SubmissionMedia
                                  url={submission.media_url_2}
                                  label="💻 Capture du programme"
                                />
                              )}
                            </Box>
                          )}

                          {submission.review_notes && (
                            <Box className={styles.reviewNotes}>
                              <Text size="2">
                                <strong>🤖 Message de Tonton Toto :</strong> {submission.review_notes}
                              </Text>
                            </Box>
                          )}
                        </Card>
                      ))}
                    </Box>
                  )}
                </Box>
              )}

              <Text size="1" color="gray" className={styles.expandHint}>
                {expandedMission === mission.id ? '▲ Réduire' : '▼ Voir plus'}
              </Text>
            </Card>
          ))}
          {lockedCount > 0 && (
            <Box className={styles.locked}>
              <Text size="3">
                🔒 Encore {lockedCount} mission{lockedCount > 1 ? 's' : ''} à débloquer. Réussis
                ta mission en cours pour découvrir la suivante&nbsp;!
              </Text>
            </Box>
          )}
        </Box>
      )}
    </Container>
  );
}
