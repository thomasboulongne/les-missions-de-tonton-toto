import { useState, useEffect, useCallback, useId, useRef } from "react";
import {
  Box,
  Button,
  Callout,
  Checkbox,
  Flex,
  Text,
  TextArea,
  TextField,
  Select,
  Heading,
} from "@radix-ui/themes";
import { createMission, updateMission } from "../../lib/api";
import {
  describeNewMission,
  describePublished,
} from "../../lib/notificationResult";
import { errorText } from "../../lib/errors";
import { MediaUpload } from "../MediaUpload";
import { MissionCard } from "../MissionCard";
import type {
  CreateMissionInput,
  Difficulty,
  Mission,
  MissionWithSubmissions,
} from "../../types";
import { bannerPrompt, type BannerSubject } from "../../missions/banner";
import type { MissionDraft } from "../../missions/types";
import styles from "./MissionForm.module.css";

/** One item per non-empty line. */
function lines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const difficulties: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "⭐ Facile" },
  { value: "tricky", label: "⚡ Costaud" },
  { value: "expert", label: "🚀 Expert" },
];

interface MissionFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  mission?: MissionWithSubmissions | null;
  /**
   * A new mission to start from (a ready-made idea, or one from AI). Each
   * new object fills the form again.
   */
  prefill?: MissionDraft | null;
}

export function MissionForm({
  onSuccess,
  onCancel,
  mission,
  prefill,
}: MissionFormProps) {
  const isEditing = !!mission;
  // A mission the nephew has started stays published.
  const canBeDraft =
    !mission || mission.is_draft || mission.submissions.length === 0;

  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [objective, setObjective] = useState("");
  const [constraintsText, setConstraintsText] = useState("");
  const [criteriaText, setCriteriaText] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [setupImageUrl, setSetupImageUrl] = useState("");
  const [hint1, setHint1] = useState("");
  const [hint2, setHint2] = useState("");
  const [isDraft, setIsDraft] = useState(false);
  const [notifyKid, setNotifyKid] = useState(true);
  const [uploadsInProgress, setUploadsInProgress] = useState(0);
  const trackUpload = (uploading: boolean) =>
    setUploadsInProgress((count) => Math.max(0, count + (uploading ? 1 : -1)));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Title of the idea the form was filled with, until the mission is created.
  const [prefilledFrom, setPrefilledFrom] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const id = useId();

  // Fill the form with an idea, keeping the images and options.
  useEffect(() => {
    if (!prefill || mission) return;
    setTitle(prefill.title);
    setStory(prefill.story);
    setObjective(prefill.objective);
    setConstraintsText(prefill.constraints.join("\n"));
    setCriteriaText(prefill.success_criteria.join("\n"));
    setDifficulty(prefill.difficulty);
    setHint1(prefill.hint1);
    setHint2(prefill.hint2);
    setError(null);
    setSuccess(null);
    setPrefilledFrom(prefill.title);
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [prefill, mission]);

  // Populate form when editing
  useEffect(() => {
    if (mission) {
      setTitle(mission.title);
      setStory(mission.story);
      setObjective(mission.objective);
      setConstraintsText(mission.constraints.join("\n"));
      setCriteriaText(mission.success_criteria.join("\n"));
      setDifficulty(mission.difficulty);

      setBannerImageUrl(mission.banner_image_url || "");
      setSetupImageUrl(mission.setup_image_url || "");
      setHint1(mission.hint1 || "");
      setHint2(mission.hint2 || "");
      setIsDraft(mission.is_draft);
    }
  }, [mission]);

  const resetForm = () => {
    setTitle("");
    setStory("");
    setObjective("");
    setConstraintsText("");
    setCriteriaText("");
    setDifficulty("easy");
    setBannerImageUrl("");
    setSetupImageUrl("");
    setHint1("");
    setHint2("");
    setIsDraft(false);
  };

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setIsSubmitting(true);

      try {
        const constraints = lines(constraintsText);
        const success_criteria = lines(criteriaText);

        const data: CreateMissionInput = {
          title,
          story,
          objective,
          constraints,
          success_criteria,
          difficulty,
          banner_image_url: bannerImageUrl || undefined,
          setup_image_url: setupImageUrl || undefined,
          hint1: hint1.trim() || undefined,
          hint2: hint2.trim() || undefined,
          is_draft: isDraft,
        };
        // Only a mission the nephew can see now is worth a notification.
        const publishing = !isDraft && (!isEditing || mission.is_draft);

        if (isEditing) {
          // null removes an image or a hint that was emptied.
          const saved = await updateMission(mission.id, {
            ...data,
            banner_image_url: data.banner_image_url ?? null,
            setup_image_url: data.setup_image_url ?? null,
            hint1: data.hint1 ?? null,
            hint2: data.hint2 ?? null,
            notify_kid: publishing && notifyKid,
          });
          setSuccess(
            publishing
              ? describePublished(saved)
              : saved.is_draft && !mission.is_draft
                ? "📝 Mission remise en brouillon : ton neveu ne la voit plus."
                : "✅ Mission mise à jour !"
          );
        } else {
          const created = await createMission({
            ...data,
            notify_kid: publishing && notifyKid,
          });
          setSuccess(describeNewMission(created));
          resetForm();
          setPrefilledFrom(null);
        }

        setTimeout(() => {
          setSuccess(null);
          onSuccess?.();
        }, 4000);
      } catch (err) {
        setError(
          `${
            isEditing
              ? "Impossible de mettre à jour la mission"
              : "Impossible de créer la mission"
          } : ${errorText(err)}`
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isEditing,
      mission,
      title,
      story,
      objective,
      constraintsText,
      criteriaText,
      difficulty,
      bannerImageUrl,
      setupImageUrl,
      hint1,
      hint2,
      isDraft,
      notifyKid,
      onSuccess,
    ]
  );

  // What the nephew will see, as the form stands.
  const preview: Mission = {
    id: mission?.id ?? 0,
    title: title.trim() || "Titre de la mission",
    story: story.trim() || "L'histoire de la mission…",
    objective: objective.trim() || "Ce qu'il doit faire…",
    constraints: lines(constraintsText),
    success_criteria: lines(criteriaText),
    difficulty,
    banner_image_url: bannerImageUrl || null,
    setup_image_url: setupImageUrl || null,
    hint1: hint1.trim() || null,
    hint2: hint2.trim() || null,
    created_at: mission?.created_at ?? "",
    position: mission?.position ?? null,
    is_draft: isDraft,
  };

  return (
    <div className={styles.layout}>
      <Box className={styles.container} ref={containerRef}>
        <Flex justify="between" align="center" mb="4">
          <Heading
            size="5"
            className={styles.heading}
            style={{ marginBottom: 0 }}
          >
            {isEditing
              ? `Modifier la mission #${mission.id}`
              : "Nouvelle mission"}
          </Heading>
          {isEditing && onCancel && (
            <Button variant="soft" color="gray" onClick={onCancel}>
              ✕ Annuler
            </Button>
          )}
        </Flex>

        {prefilledFrom && !isEditing && (
          <Callout.Root color="cyan" mb="4">
            <Callout.Text>
              ✨ Rempli avec « {prefilledFrom} ». Relis-la, change ce que tu
              veux, ajoute une image si tu en as une, puis crée la mission.
            </Callout.Text>
          </Callout.Root>
        )}

        <form onSubmit={handleSubmit}>
          <Flex direction="column" gap="4">
            <Box>
              <Text
                as="label"
                htmlFor={`${id}-title`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Titre *
              </Text>
              <TextField.Root
                id={`${id}-title`}
                placeholder="Le Robot Danseur"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </Box>

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-story`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Histoire (accroche) *
              </Text>
              <TextArea
                id={`${id}-story`}
                placeholder="Tonton Toto a découvert que son mBot2 adore la musique..."
                value={story}
                onChange={(e) => setStory(e.target.value)}
                required
                rows={3}
              />
            </Box>

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-objective`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Objectif *
              </Text>
              <TextArea
                id={`${id}-objective`}
                placeholder="Programme le mBot2 pour qu'il fasse une danse de 10 secondes"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                required
                rows={2}
              />
            </Box>

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-constraints`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Contraintes * (une par ligne)
              </Text>
              <TextArea
                id={`${id}-constraints`}
                placeholder="Utilise au moins 3 mouvements différents&#10;Le robot doit tourner au moins une fois"
                value={constraintsText}
                onChange={(e) => setConstraintsText(e.target.value)}
                required
                rows={3}
              />
            </Box>

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-criteria`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Critères de réussite * (un par ligne)
              </Text>
              <TextArea
                id={`${id}-criteria`}
                placeholder="Le robot bouge pendant au moins 10 secondes&#10;On voit au moins 3 mouvements distincts"
                value={criteriaText}
                onChange={(e) => setCriteriaText(e.target.value)}
                required
                rows={3}
              />
            </Box>

            <Box>
              <Text as="label" size="2" weight="bold" className={styles.label}>
                Difficulté
              </Text>
              <Select.Root
                key={`difficulty-${mission?.id ?? "new"}`}
                value={difficulty}
                onValueChange={(v) => {
                  if (v && difficulties.some((d) => d.value === v)) {
                    setDifficulty(v as Difficulty);
                  }
                }}
              >
                <Select.Trigger className={styles.select} />
                <Select.Content>
                  {difficulties.map((difficulty) => (
                    <Select.Item key={difficulty.value} value={difficulty.value}>
                      {difficulty.label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Box>

            <MediaUpload
              label="Image bannière"
              value={bannerImageUrl}
              onChange={setBannerImageUrl}
              placeholder="Glisse une image de bannière ou clique pour la choisir"
              acceptVideo={false}
              onUploadingChange={trackUpload}
            />
            {!bannerImageUrl && (
              <BannerRecipe title={title} story={story} objective={objective} />
            )}

            <MediaUpload
              label="Image de configuration"
              value={setupImageUrl}
              onChange={setSetupImageUrl}
              placeholder="Glisse une image de configuration ou clique pour la choisir"
              acceptVideo={false}
              onUploadingChange={trackUpload}
            />

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-hint1`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Indice 1
              </Text>
              <TextArea
                id={`${id}-hint1`}
                placeholder="Premier indice pour aider..."
                value={hint1}
                onChange={(e) => setHint1(e.target.value)}
                rows={2}
              />
            </Box>

            <Box>
              <Text
                as="label"
                htmlFor={`${id}-hint2`}
                size="2"
                weight="bold"
                className={styles.label}
              >
                Indice 2
              </Text>
              <TextArea
                id={`${id}-hint2`}
                placeholder="Deuxième indice si besoin..."
                value={hint2}
                onChange={(e) => setHint2(e.target.value)}
                rows={2}
              />
            </Box>

            {canBeDraft && (
              <Text as="label" size="2">
                <Flex gap="2" align="center">
                  <Checkbox
                    checked={isDraft}
                    onCheckedChange={(checked) => setIsDraft(checked === true)}
                  />
                  📝 Garder en brouillon (ton neveu ne la verra pas)
                </Flex>
              </Text>
            )}

            {!isDraft && (!isEditing || mission.is_draft) && (
              <Text as="label" size="2">
                <Flex gap="2" align="center">
                  <Checkbox
                    checked={notifyKid}
                    onCheckedChange={(checked) => setNotifyKid(checked === true)}
                  />
                  🔔 Envoyer une notification à mon neveu
                </Flex>
              </Text>
            )}

            {error && (
              <Text color="red" size="2" role="alert">
                {error}
              </Text>
            )}

            {success && (
              <Box className={styles.successMessage} role="status">
                {success}
              </Box>
            )}

            <Button
              type="submit"
              size="3"
              disabled={isSubmitting || uploadsInProgress > 0}
              className={styles.submitButton}
            >
              {uploadsInProgress > 0
                ? "⏳ Attends la fin de l'envoi des images..."
                : isSubmitting
                ? isEditing
                  ? "Mise à jour..."
                  : "Création en cours..."
                : isEditing
                ? mission.is_draft && !isDraft
                  ? "🚀 Publier la mission"
                  : "💾 Enregistrer les modifications"
                : isDraft
                ? "📝 Enregistrer le brouillon"
                : "🎯 Créer la mission"}
            </Button>
          </Flex>
        </form>
      </Box>

      {/* Beside the form on a computer, under it on a phone. */}
      <aside className={styles.preview} aria-label="Aperçu de la mission">
        <Heading as="h2" size="3" className={styles.previewTitle}>
          👀 Ce que ton neveu verra
        </Heading>
        <MissionCard mission={preview} />
      </aside>
    </div>
  );
}

/**
 * No picture yet: the recipe for one, built from the mission, to paste into
 * an image generator. Every banner then shows his own mBot2 in the same
 * style (src/missions/banner.ts).
 */
function BannerRecipe(mission: BannerSubject) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const ready = mission.title.trim() !== "" && mission.story.trim() !== "";
  const prompt = bannerPrompt(mission);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // No clipboard here: the recipe opens, to select it by hand.
      setOpen(true);
    }
  };

  return (
    <Box className={styles.bannerRecipe} data-testid="banner-recipe">
      <Text as="p" size="2">
        🎨 Pas encore d'image ? Copie la recette, colle-la dans ChatGPT ou un
        autre générateur d'images, puis dépose l'image juste au-dessus.
      </Text>
      <Flex gap="3" align="center" wrap="wrap" mt="2">
        <Button
          type="button"
          size="2"
          variant="soft"
          disabled={!ready}
          onClick={copy}
        >
          {copied ? "✅ Recette copiée" : "📋 Copier la recette de l'image"}
        </Button>
        {!ready && (
          <Text size="1" color="gray">
            Écris d'abord le titre et l'histoire : la recette s'en sert.
          </Text>
        )}
      </Flex>
      {ready && (
        <details
          className={styles.recipeText}
          open={open}
          onToggle={(event) => setOpen(event.currentTarget.open)}
        >
          <summary>Voir la recette</summary>
          <pre>{prompt}</pre>
        </details>
      )}
    </Box>
  );
}
