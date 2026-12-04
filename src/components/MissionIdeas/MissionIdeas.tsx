import { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Flex,
  Heading,
  SegmentedControl,
  Select,
  Spinner,
  Text,
  TextArea,
} from "@radix-ui/themes";
import { DifficultyBadge } from "../DifficultyBadge";
import { ApiError } from "../../lib/api";
import { errorText } from "../../lib/errors";
import {
  formatUsd,
  getMissionAiStatus,
  inventMission,
} from "../../lib/missionIdeas";
import {
  CHAPTERS,
  DIFFICULTY_RULES,
  MISSION_LIBRARY,
  PITFALLS,
  ROBOT_FACTS,
  SKILLS,
  WRITING_RULES,
  chapterById,
  nextIdea,
  toDraft,
  usedIdeas,
  type ChapterId,
  type GenerationResult,
  type MissionAiStatus,
  type MissionDraft,
  type MissionProposal,
} from "../../missions";
import type { Difficulty } from "../../types";
import styles from "./MissionIdeas.module.css";

interface MissionIdeasProps {
  /** The missions already in the app, to suggest what comes next. */
  missions: { title: string }[];
  /** Fill the new mission form with this mission. */
  onUse: (mission: MissionDraft) => void;
}

/**
 * Above the new mission form: ready-made missions in a sensible order, or
 * a new one invented by AI, to start from instead of a blank page.
 */
export function MissionIdeas({ missions, onUse }: MissionIdeasProps) {
  const [mode, setMode] = useState<"library" | "ai">("library");

  return (
    <Card className={styles.panel} data-testid="mission-ideas">
      <Flex
        justify="between"
        align="center"
        gap="3"
        wrap="wrap"
        className={styles.header}
      >
        <Heading size="4" className={styles.heading}>
          💡 Besoin d'une idée ?
        </Heading>
        <SegmentedControl.Root
          value={mode}
          onValueChange={(value) => setMode(value as "library" | "ai")}
        >
          <SegmentedControl.Item value="library">
            📚 Missions prêtes
          </SegmentedControl.Item>
          <SegmentedControl.Item value="ai">
            ✨ Inventer avec l'IA
          </SegmentedControl.Item>
        </SegmentedControl.Root>
      </Flex>

      {mode === "library" ? (
        <LibraryPicker missions={missions} onUse={onUse} />
      ) : (
        <AiInventor onUse={onUse} />
      )}

      <WritingGuide />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Ready-made missions

function LibraryPicker({ missions, onUse }: MissionIdeasProps) {
  const used = useMemo(() => usedIdeas(missions), [missions]);
  const next = useMemo(() => nextIdea(missions), [missions]);
  const [chapterId, setChapterId] = useState<ChapterId>(
    next?.chapter ?? CHAPTERS[0].id,
  );
  const [open, setOpen] = useState<string | null>(null);
  const chapter = chapterById(chapterId) ?? CHAPTERS[0];
  const ideas = MISSION_LIBRARY.filter((idea) => idea.chapter === chapterId);

  return (
    <Flex direction="column" gap="3">
      <Text as="p" size="2" color="gray">
        {MISSION_LIBRARY.length} missions écrites pour le mBot2, de la toute
        première à des petits jeux complets, chapitre par chapitre. Choisis-en
        une : elle remplit le formulaire, et tu peux tout changer avant de la
        créer.
      </Text>

      {next ? (
        <Box className={styles.next}>
          <Text as="p" size="2" weight="bold">
            👉 Prochaine étape conseillée
          </Text>
          <Flex align="center" gap="2" wrap="wrap" mt="1">
            <Text size="3" weight="bold">
              {next.title}
            </Text>
            <DifficultyBadge difficulty={next.difficulty} />
            <Text size="2" color="gray">
              Chapitre {chapterById(next.chapter)?.number} · {next.minutes} min
            </Text>
          </Flex>
          <Flex gap="2" mt="2">
            <Button size="2" onClick={() => onUse(toDraft(next))}>
              Utiliser cette mission
            </Button>
            <Button
              size="2"
              variant="soft"
              onClick={() => {
                setChapterId(next.chapter);
                setOpen(next.slug);
              }}
            >
              La lire d'abord
            </Button>
          </Flex>
        </Box>
      ) : (
        <Callout.Root color="green">
          <Callout.Text>
            🎉 Toutes les missions prêtes sont déjà dans l'appli : place à
            l'IA, ou à tes propres idées !
          </Callout.Text>
        </Callout.Root>
      )}

      <Select.Root
        value={chapterId}
        onValueChange={(value) => {
          setChapterId(value as ChapterId);
          setOpen(null);
        }}
      >
        <Select.Trigger aria-label="Chapitre" />
        <Select.Content>
          {CHAPTERS.map((c) => {
            const inChapter = MISSION_LIBRARY.filter((m) => m.chapter === c.id);
            const done = inChapter.filter((m) => used.has(m.slug)).length;
            return (
              <Select.Item key={c.id} value={c.id}>
                Chapitre {c.number} · {c.title} ({done}/{inChapter.length})
              </Select.Item>
            );
          })}
        </Select.Content>
      </Select.Root>
      <Text as="p" size="2" color="gray">
        {chapter.goal}
      </Text>

      <Flex direction="column" gap="2">
        {ideas.map((idea) => {
          const isOpen = open === idea.slug;
          return (
            <Box key={idea.slug} className={styles.idea}>
              <button
                type="button"
                className={styles.ideaButton}
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : idea.slug)}
              >
                <Flex align="center" gap="2" wrap="wrap">
                  <Text weight="bold">{idea.title}</Text>
                  <DifficultyBadge difficulty={idea.difficulty} />
                  <Text size="2" color="gray">
                    {idea.minutes} min
                  </Text>
                  {used.has(idea.slug) && (
                    <Badge color="gray">Déjà dans l'appli</Badge>
                  )}
                </Flex>
                <Text size="2" color="gray">
                  {isOpen ? "▲" : "▼"}
                </Text>
              </button>
              {isOpen && (
                <Box className={styles.ideaBody}>
                  <ProposalPreview proposal={idea} />
                  <Button mt="3" onClick={() => onUse(toDraft(idea))}>
                    Utiliser cette mission
                  </Button>
                </Box>
              )}
            </Box>
          );
        })}
      </Flex>
    </Flex>
  );
}

// ---------------------------------------------------------------------------
// New missions from AI

const AUTO = "auto";

function message(error: unknown): string {
  if (error instanceof ApiError || error instanceof TypeError) {
    return errorText(error);
  }
  return error instanceof Error ? error.message : "erreur inconnue.";
}

function AiInventor({ onUse }: Pick<MissionIdeasProps, "onUse">) {
  const [status, setStatus] = useState<MissionAiStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [wish, setWish] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | typeof AUTO>(AUTO);
  const [chapter, setChapter] = useState<ChapterId | typeof AUTO>(AUTO);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Proposals Thomas passed on, so the next one is different.
  const [passed, setPassed] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);

  const refreshStatus = () =>
    getMissionAiStatus().then(
      (s) => {
        setStatus(s);
        setStatusError(null);
      },
      (err) => setStatusError(message(err)),
    );

  useEffect(() => {
    refreshStatus();
    return () => abort.current?.abort();
  }, []);

  const invent = async (avoid: string[]) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setError(null);
    setElapsed(0);
    const startedAt = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.round((Date.now() - startedAt) / 1000)),
      1000,
    );
    try {
      const invented = await inventMission(
        {
          difficulty: difficulty === AUTO ? undefined : difficulty,
          chapter: chapter === AUTO ? undefined : chapter,
          wish: wish.trim() || undefined,
          avoid: avoid.length > 0 ? avoid : undefined,
        },
        controller.signal,
      );
      setResult(invented);
    } catch (err) {
      if (!controller.signal.aborted) setError(message(err));
    } finally {
      clearInterval(timer);
      if (!controller.signal.aborted) {
        setRunning(false);
        refreshStatus();
      }
    }
  };

  if (statusError) {
    return (
      <Callout.Root color="red">
        <Callout.Text>
          Impossible de savoir si l'IA est disponible : {statusError}
        </Callout.Text>
      </Callout.Root>
    );
  }
  if (!status) {
    return (
      <Flex align="center" gap="2">
        <Spinner /> <Text color="gray">Un instant…</Text>
      </Flex>
    );
  }

  const credits = (usd: number) =>
    status.viaNetlify
      ? ` (≈ ${Math.max(1, Math.round(usd * status.creditsPerUsd))} crédits Netlify)`
      : "";

  return (
    <Flex direction="column" gap="3">
      <Text as="p" size="2" color="gray">
        L'IA invente une mission qui suit les mêmes règles que les missions
        prêtes, en tenant compte de ce que ton neveu a déjà fait et de ce qui
        lui a semblé difficile. Elle remplit le formulaire : relis-la avant de
        la créer.
      </Text>

      {!status.available && <Unavailable status={status} />}

      {status.available && (
        <>
          <Box>
            <Text as="label" size="2" weight="bold" htmlFor="mission-wish">
              Une envie ? (facultatif)
            </Text>
            <TextArea
              id="mission-wish"
              mt="1"
              rows={2}
              maxLength={600}
              placeholder="Ex. : il adore les dinosaures · une mission avec des gobelets · il a eu du mal avec les boucles, on consolide"
              value={wish}
              onChange={(e) => setWish(e.target.value)}
            />
          </Box>
          <Flex gap="3" wrap="wrap">
            <Box className={styles.choice}>
              <Text as="div" size="2" weight="bold" mb="1">
                Difficulté
              </Text>
              <Select.Root
                value={difficulty}
                onValueChange={(v) => setDifficulty(v as Difficulty | typeof AUTO)}
              >
                <Select.Trigger aria-label="Difficulté" />
                <Select.Content>
                  <Select.Item value={AUTO}>Au choix de l'IA</Select.Item>
                  <Select.Item value="easy">⭐ Facile</Select.Item>
                  <Select.Item value="tricky">⚡ Costaud</Select.Item>
                  <Select.Item value="expert">🚀 Expert</Select.Item>
                </Select.Content>
              </Select.Root>
            </Box>
            <Box className={styles.choice}>
              <Text as="div" size="2" weight="bold" mb="1">
                Thème
              </Text>
              <Select.Root
                value={chapter}
                onValueChange={(v) => setChapter(v as ChapterId | typeof AUTO)}
              >
                <Select.Trigger aria-label="Thème" />
                <Select.Content>
                  <Select.Item value={AUTO}>Au choix de l'IA</Select.Item>
                  {CHAPTERS.map((c) => (
                    <Select.Item key={c.id} value={c.id}>
                      {c.number}. {c.title}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Box>
          </Flex>
          <Flex gap="2" align="center" wrap="wrap">
            <Button
              size="3"
              disabled={running}
              onClick={() => {
                setPassed([]);
                invent([]);
              }}
            >
              {running ? <Spinner /> : "✨"} Inventer une mission
            </Button>
            {running && (
              <Text size="2" color="gray" role="status">
                L'IA écrit la mission… {elapsed} s (souvent 20 à 60 s)
              </Text>
            )}
          </Flex>
        </>
      )}

      {error && (
        <Callout.Root color="red" role="alert">
          <Callout.Text>{error}</Callout.Text>
        </Callout.Root>
      )}

      {result && (
        <Box className={styles.result}>
          {result.warnings.length > 0 && (
            <Callout.Root color="orange" mb="3">
              <Callout.Text>
                ⚠️ À vérifier : {result.warnings.join(" ")}
              </Callout.Text>
            </Callout.Root>
          )}
          <Heading size="4" mb="2">
            {result.mission.title}
          </Heading>
          <ProposalPreview proposal={result.mission} />
          <Flex gap="2" mt="3" wrap="wrap">
            <Button onClick={() => onUse(toDraft(result.mission))}>
              Utiliser cette mission
            </Button>
            <Button
              variant="soft"
              disabled={running || !status.available}
              onClick={() => {
                const avoid = [...passed, result.mission.title].slice(-10);
                setPassed(avoid);
                invent(avoid);
              }}
            >
              🔁 Une autre idée
            </Button>
          </Flex>
          <Text as="p" size="1" color="gray" mt="2">
            Coût de cette mission : {formatUsd(result.costUsd)}
            {credits(result.costUsd)}.
          </Text>
        </Box>
      )}

      {status.reason !== "no-key" && (
        <Text as="p" size="1" color="gray">
          Ce mois-ci : {formatUsd(status.month.usd)} sur{" "}
          {formatUsd(status.month.budgetUsd)} de budget
          {credits(status.month.budgetUsd)} · {status.month.count}{" "}
          {status.month.count > 1 ? "missions inventées" : "mission inventée"}.
        </Text>
      )}
    </Flex>
  );
}

function Unavailable({ status }: { status: MissionAiStatus }) {
  let text: string;
  if (status.reason === "budget") {
    text = `Le budget IA du mois est dépensé (${formatUsd(
      status.month.usd,
    )} sur ${formatUsd(
      status.month.budgetUsd,
    )}). Il repart à zéro le 1er du mois, ou augmente MISSION_AI_MONTHLY_BUDGET_USD dans Netlify.`;
  } else if (status.reason === "disabled") {
    text =
      "L'IA est désactivée sur ce site (MISSION_AI_MONTHLY_BUDGET_USD vaut 0 dans Netlify).";
  } else {
    text =
      "L'IA n'est pas encore branchée sur ce site. Deux façons de l'allumer : une clé ANTHROPIC_API_KEY dans les variables d'environnement Netlify (facturée par Anthropic), ou, si ton équipe Netlify est sur un plan à crédits, « AI enablement » dans les réglages de l'équipe (facturé en crédits Netlify). Puis redéploie le site.";
  }
  return (
    <Callout.Root color="gray">
      <Callout.Text>{text}</Callout.Text>
    </Callout.Root>
  );
}

// ---------------------------------------------------------------------------
// Shared pieces

function ProposalPreview({ proposal }: { proposal: MissionProposal }) {
  const chapter = chapterById(proposal.chapter);
  return (
    <Flex direction="column" gap="3" className={styles.preview}>
      <Flex gap="2" wrap="wrap" align="center">
        <DifficultyBadge difficulty={proposal.difficulty} />
        <Badge color="gray">⏱ {proposal.minutes} min</Badge>
        {chapter && (
          <Badge color="cyan">
            Chapitre {chapter.number} · {chapter.title}
          </Badge>
        )}
      </Flex>
      {proposal.why && (
        <Text as="p" size="2" color="gray">
          💬 {proposal.why}
        </Text>
      )}
      <Text as="p">{proposal.story}</Text>
      <Section title="🎯 Objectif">
        <Text as="p">{proposal.objective}</Text>
      </Section>
      <Section title="📋 Contraintes">
        <ul className={styles.list}>
          {proposal.constraints.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
      <Section title="✅ Critères de réussite">
        <ul className={styles.list}>
          {proposal.success_criteria.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
      <Section title="💡 Indice 1">
        <Text as="p">{proposal.hint1}</Text>
      </Section>
      <Section title="💡 Indice 2">
        <Text as="p">{proposal.hint2}</Text>
      </Section>
      <Box className={styles.tontonNote}>
        <Text as="p" size="2" weight="bold">
          🧑 Pour Tonton (pas affiché à ton neveu)
        </Text>
        <Text as="p" size="2">
          🧭 Notions : {proposal.skills.map((s) => SKILLS[s]).join(", ")}
        </Text>
        {proposal.materials.length > 0 && (
          <Text as="p" size="2">
            📦 À préparer : {proposal.materials.join(" · ")}
          </Text>
        )}
        <Text as="p" size="2">
          {proposal.tonton_note}
        </Text>
      </Box>
    </Flex>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Box>
      <Text as="p" size="2" weight="bold" className={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

function WritingGuide() {
  return (
    <Flex direction="column" gap="2" mt="4">
      <details className={styles.details}>
        <summary>📏 Les règles d'une bonne mission</summary>
        {WRITING_RULES.map((section) => (
          <Box key={section.title} mt="2">
            <Text as="p" size="2" weight="bold">
              {section.title}
            </Text>
            <ul className={styles.list}>
              {section.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </Box>
        ))}
        <ul className={styles.list}>
          {Object.values(DIFFICULTY_RULES).map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </details>
      <details className={styles.details}>
        <summary>🤖 Ce que le robot sait faire, et les pièges</summary>
        <ul className={styles.list}>
          {[...ROBOT_FACTS, ...PITFALLS].map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </details>
    </Flex>
  );
}
