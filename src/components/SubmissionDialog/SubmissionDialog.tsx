import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, Button, Flex, Text, TextArea, Box } from '@radix-ui/themes';
import { blockCount, blocksText, readProgram } from '../../editor/saved';
import { createSubmission, getRevealedHints } from '../../lib/api';
import { MediaUpload } from '../MediaUpload';
import { Mascot } from '../Mascot';
import { enablePush, getPushState } from '../../lib/pushNotifications';
import styles from './SubmissionDialog.module.css';

const CLOSE_DELAY_MS = 2500;

// "asking": offer notifications after sending; "enabled": just turned on.
type PushPrompt = 'hidden' | 'asking' | 'enabled';

interface SubmissionDialogProps {
  missionId: number;
  missionTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function SubmissionDialog({
  missionId,
  missionTitle,
  open,
  onOpenChange,
  onSuccess,
}: SubmissionDialogProps) {
  const [whatHappened, setWhatHappened] = useState('');
  const [whatWasHard, setWhatWasHard] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaUrl2, setMediaUrl2] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pushPrompt, setPushPrompt] = useState<PushPrompt>('hidden');
  const [uploadsInProgress, setUploadsInProgress] = useState(0);
  const closeTimer = useRef<number | undefined>(undefined);
  const trackUpload = (uploading: boolean) =>
    setUploadsInProgress((count) => Math.max(0, count + (uploading ? 1 : -1)));

  // The mission's program in the atelier on this device, read as the form
  // opens: it goes with the mission instead of a screenshot.
  const program = useMemo(
    () => (open ? readProgram(missionId) : null),
    [open, missionId],
  );
  const programBlocks = blockCount(program);
  const attached = programBlocks > 0 ? program : null;

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const resetForm = () => {
    window.clearTimeout(closeTimer.current);
    setWhatHappened('');
    setWhatWasHard('');
    setMediaUrl('');
    setMediaUrl2('');
    setError(null);
    setSuccess(false);
    setPushPrompt('hidden');
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) resetForm();
    onOpenChange(isOpen);
  };

  const closeSoon = (delay = CLOSE_DELAY_MS) => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => handleOpenChange(false), delay);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    // Tonton Toto sees how many hints were opened on this device.
    const hints = getRevealedHints(missionId);
    try {
      await createSubmission({
        mission_id: missionId,
        what_happened: whatHappened,
        what_was_hard: whatWasHard || undefined,
        media_url: mediaUrl || undefined,
        media_url_2: attached ? undefined : mediaUrl2 || undefined,
        hints_used: Number(hints.hint1) + Number(hints.hint2),
        program: attached ?? undefined,
      });
    } catch {
      setError('Oups ! Une erreur est survenue. Réessaie !');
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(false);
    setSuccess(true);
    // The page behind refreshes right away; this dialog stays on its
    // success screen until it closes.
    onSuccess?.();

    const pushState = await getPushState('kid').catch(() => 'unsupported');
    if (pushState === 'off') {
      setPushPrompt('asking');
    } else {
      closeSoon();
    }
  };

  const handleEnablePush = async () => {
    try {
      if ((await enablePush('kid')) === 'on') setPushPrompt('enabled');
    } catch {
      // The page behind still offers the button.
    }
    closeSoon(1500);
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Content maxWidth="500px" className={styles.dialog}>
        <Dialog.Title className={styles.title}>
          {success ? '🚀 Mission envoyée !' : '📮 Envoie ta mission à Tonton'}
        </Dialog.Title>
        <Dialog.Description className={styles.description}>
          Mission : <strong>{missionTitle}</strong>
        </Dialog.Description>

        {success ? (
          <Box className={styles.successMessage}>
            <span className={styles.liftOff}>
              <Mascot pose="sending" size={128} />
            </span>
            <Text size="5" weight="bold">
              Ta mission est partie chez Tonton Toto !
            </Text>
            <Text color="gray">Il va la regarder et te répondre ici.</Text>

            {pushPrompt === 'asking' && (
              <Box className={styles.pushPrompt}>
                <Text size="2" className={styles.pushText}>
                  🔔 Tu veux être prévenu quand Tonton Toto te répond ?
                </Text>
                <Flex gap="2" mt="3" justify="center">
                  <Button size="2" onClick={handleEnablePush}>
                    Oui !
                  </Button>
                  <Button
                    size="2"
                    variant="soft"
                    color="gray"
                    onClick={() => handleOpenChange(false)}
                  >
                    Plus tard
                  </Button>
                </Flex>
              </Box>
            )}

            {pushPrompt === 'enabled' && (
              <Text size="2">🔔 C'est noté, tu seras prévenu !</Text>
            )}
          </Box>
        ) : (
          <form onSubmit={handleSubmit}>
            <Flex direction="column" gap="4">
              <Box>
                <Text
                  as="label"
                  htmlFor="what-happened"
                  size="2"
                  weight="bold"
                  className={styles.label}
                >
                  Qu'est-ce qui s'est passé ? *
                </Text>
                <TextArea
                  id="what-happened"
                  placeholder="Raconte comment s'est passée ta mission..."
                  value={whatHappened}
                  onChange={(e) => setWhatHappened(e.target.value)}
                  required
                  rows={4}
                  className={styles.textarea}
                />
              </Box>

              <Box>
                <Text
                  as="label"
                  htmlFor="what-was-hard"
                  size="2"
                  weight="bold"
                  className={styles.label}
                >
                  Qu'est-ce qui était difficile ?
                </Text>
                <TextArea
                  id="what-was-hard"
                  placeholder="Y a-t-il eu des trucs compliqués ?"
                  value={whatWasHard}
                  onChange={(e) => setWhatWasHard(e.target.value)}
                  rows={2}
                  className={styles.textarea}
                />
              </Box>

              <MediaUpload
                label="🤖 Vidéo du robot en action"
                value={mediaUrl}
                onChange={setMediaUrl}
                placeholder="Montre ton robot qui fait la mission !"
                acceptVideo
                onUploadingChange={trackUpload}
              />

              {attached ? (
                <Box className={styles.program} data-testid="attached-program">
                  <Text as="p" size="2" weight="bold" className={styles.label}>
                    🧩 Ton programme
                  </Text>
                  <Text as="p" size="2">
                    Ton programme de l'atelier ({blocksText(programBlocks)})
                    part avec ta mission. Tonton Toto verra tes blocs !
                  </Text>
                </Box>
              ) : (
                <MediaUpload
                  label="💻 Capture d'écran du programme"
                  value={mediaUrl2}
                  onChange={setMediaUrl2}
                  placeholder="Montre ton programme mBlock"
                  acceptVideo={false}
                  onUploadingChange={trackUpload}
                />
              )}

              {error && (
                <Text color="red" size="2">
                  {error}
                </Text>
              )}

              {/* Stays at the bottom of the screen while he fills the form,
                  so "Envoyer" is always in sight on a phone. */}
              <Flex gap="3" justify="end" className={styles.actions}>
                <Dialog.Close>
                  <Button size="3" variant="soft" color="gray" type="button">
                    Annuler
                  </Button>
                </Dialog.Close>
                <Button
                  size="3"
                  type="submit"
                  disabled={
                    !whatHappened.trim() || isSubmitting || uploadsInProgress > 0
                  }
                  className={styles.submitButton}
                >
                  {uploadsInProgress > 0
                    ? '⏳ Attends la fin de l\'envoi...'
                    : isSubmitting
                      ? 'Envoi en cours...'
                      : '🚀 Envoyer !'}
                </Button>
              </Flex>
            </Flex>
          </form>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}

