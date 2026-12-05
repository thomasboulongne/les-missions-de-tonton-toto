import type { SerializedWorkspace } from './editor/python';

export type Difficulty = 'easy' | 'tricky' | 'expert';

/** A program from the atelier, as Blockly saves it (JSON). */
export type Program = SerializedWorkspace;

export type SubmissionStatus = 'pending' | 'approved' | 'needs_work';

export interface Mission {
  id: number;
  title: string;
  story: string;
  objective: string;
  constraints: string[];
  success_criteria: string[];
  difficulty: Difficulty;
  banner_image_url: string | null;
  setup_image_url: string | null;
  hint1: string | null;
  hint2: string | null;
  created_at: string;
  /** Thomas's order, 1 first: the nephew works through the missions in it. */
  position: number | null;
  /** Hidden from the nephew until Thomas publishes it. */
  is_draft: boolean;
}

export interface Submission {
  id: number;
  mission_id: number;
  what_happened: string;
  what_was_hard: string | null;
  media_url: string | null;
  media_url_2: string | null;
  submitted_at: string;
  reviewed: boolean;
  review_notes: string | null;
  status: SubmissionStatus;
  reviewed_at: string | null;
  /** How many of the mission's hints he had opened (null: not known). */
  hints_used: number | null;
  /** The mission's program from the atelier (null: programmed elsewhere). */
  program: Program | null;
}

export interface SubmissionWithMission extends Submission {
  mission_title: string;
}

/** One published mission, as the nephew's progress shows it. */
export interface ProgressStep {
  id: number;
  state: "done" | "current" | "upcoming";
  /** Null for the missions he hasn't reached. */
  title: string | null;
}

export interface MissionWithSubmissions extends Mission {
  submissions: Submission[];
  /** The one the nephew is working on. */
  is_current: boolean;
}

export interface CreateMissionInput {
  title: string;
  story: string;
  objective: string;
  constraints: string[];
  success_criteria: string[];
  difficulty: Difficulty;
  banner_image_url?: string;
  setup_image_url?: string;
  hint1?: string;
  hint2?: string;
  /** Saved without the nephew seeing it (default false). */
  is_draft?: boolean;
}

/** Fields to change on a mission; null removes an optional one. */
export type UpdateMissionInput = Partial<
  Omit<
    CreateMissionInput,
    'banner_image_url' | 'setup_image_url' | 'hint1' | 'hint2'
  >
> & {
  banner_image_url?: string | null;
  setup_image_url?: string | null;
  hint1?: string | null;
  hint2?: string | null;
};

export interface CreateSubmissionInput {
  mission_id: number;
  what_happened: string;
  what_was_hard?: string;
  media_url?: string;
  media_url_2?: string;
  hints_used?: number;
  /** The mission's program from the atelier, attached automatically. */
  program?: Program;
}

export interface ReviewSubmissionInput {
  status: SubmissionStatus;
  /** Left out: keep the current message. Empty: remove it. */
  review_notes?: string;
}

/** What happened to the notification an action sent (see netlify/lib/push.ts). */
export interface PushResult {
  status: 'sent' | 'no-devices' | 'failed' | 'off';
  devices: number;
}

export interface ReviewedSubmission extends SubmissionWithMission {
  /** Null when the review didn't change anything for the nephew. */
  notification: PushResult | null;
}

/** A mission Thomas just created or changed. */
export interface SavedMission extends Mission {
  /** False for a draft, or when other missions come first. */
  is_current: boolean;
  /** Null when the nephew wasn't told (see `notify_kid`). */
  notification: PushResult | null;
}

/** Devices that receive notifications, per role. */
export interface PushDevices {
  kid: number;
  admin: number;
}
