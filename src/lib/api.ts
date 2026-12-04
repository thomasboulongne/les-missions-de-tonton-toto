import type {
  Mission,
  MissionWithSubmissions,
  Submission,
  SubmissionWithMission,
  CreateMissionInput,
  CreateSubmissionInput,
  ProgressStep,
  PushDevices,
  ReviewedSubmission,
  ReviewSubmissionInput,
  SavedMission,
  UpdateMissionInput,
} from "../types";

const API_BASE = "/.netlify/functions";

/** Fired when the server answers 401, so the app can ask to log in again. */
export const AUTH_REQUIRED_EVENT = "tonton:auth-required";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions extends RequestInit {
  /** Set to false for login calls, where a 401 means "wrong code". */
  signalAuthRequired?: boolean;
}

export async function request<T>(
  path: string,
  { signalAuthRequired = true, ...init }: RequestOptions = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}/${path}`, init);

  if (res.status === 401 && signalAuthRequired) {
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.error === "string") message = data.error;
    } catch {
      // not JSON
    }
    throw new ApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

export function jsonBody(
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body: unknown,
): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

// Missions API
export function getCurrentMission(): Promise<Mission | null> {
  return request<Mission | null>("missions?current=true");
}

/** Every published mission in order: done, current or still to come. */
export function getProgress(): Promise<ProgressStep[]> {
  return request<ProgressStep[]>("missions?progress=true");
}

/** In Thomas's order. `drafts` (Thomas only) includes the drafts. */
export function getAllMissions({ drafts = false } = {}): Promise<
  MissionWithSubmissions[]
> {
  return request<MissionWithSubmissions[]>(
    drafts ? "missions?drafts=true" : "missions",
  );
}

export function getMission(id: number): Promise<MissionWithSubmissions> {
  return request<MissionWithSubmissions>(`missions?id=${id}`);
}

export function createMission(
  data: CreateMissionInput & { notify_kid?: boolean },
): Promise<SavedMission> {
  return request<SavedMission>("missions", jsonBody("POST", data));
}

/** `notify_kid` only matters when the change publishes a draft. */
export function updateMission(
  id: number,
  data: UpdateMissionInput & { notify_kid?: boolean },
): Promise<SavedMission> {
  return request<SavedMission>("missions", jsonBody("PATCH", { id, ...data }));
}

/** Puts the missions in a new order; `order` lists every mission once. */
export async function reorderMissions(order: number[]): Promise<void> {
  await request("missions", jsonBody("PUT", { order }));
}

export async function deleteMission(id: number): Promise<void> {
  await request("missions", jsonBody("DELETE", { id }));
}

// Submissions API
export function getSubmissions(
  missionId?: number,
): Promise<SubmissionWithMission[]> {
  return request<SubmissionWithMission[]>(
    missionId ? `submissions?mission_id=${missionId}` : "submissions",
  );
}

export async function getMissionSubmission(
  missionId: number,
): Promise<Submission | null> {
  const submissions = await getSubmissions(missionId);
  // Most recent first (sorted by submitted_at DESC on the server)
  return submissions[0] ?? null;
}

export function createSubmission(
  data: CreateSubmissionInput,
): Promise<Submission> {
  return request<Submission>("submissions", jsonBody("POST", data));
}

export function reviewSubmission(
  id: number,
  data: ReviewSubmissionInput,
): Promise<ReviewedSubmission> {
  return request<ReviewedSubmission>(
    "submissions",
    jsonBody("PATCH", { id, ...data }),
  );
}

/** How many devices get notifications (admin only). */
export function getPushDevices(): Promise<PushDevices> {
  return request<PushDevices>("push-subscriptions");
}

export function getUnreadReviews(
  since: string,
): Promise<SubmissionWithMission[]> {
  return request<SubmissionWithMission[]>(
    `submissions?reviewed_since=${encodeURIComponent(since)}`,
  );
}

// Image optimization helper
export interface ImageOptimizationOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: "webp" | "avif" | "jpeg" | "png";
  fit?: "cover" | "contain" | "fill" | "inside" | "outside";
}

/**
 * Generate an optimized image URL with transformation parameters.
 *
 * @param url - Original image URL (must be a /images/ path)
 * @param options - Transformation options
 * @returns URL with query parameters for on-demand optimization
 *
 * @example
 * // Resize to 800px width with WebP format
 * getOptimizedImageUrl('/images/uploads/photo.jpg', { width: 800, format: 'webp' })
 * // => '/images/uploads/photo.jpg?w=800&f=webp'
 *
 * @example
 * // Thumbnail with custom quality
 * getOptimizedImageUrl(imageUrl, { width: 200, height: 200, quality: 70, fit: 'cover' })
 */
export function getOptimizedImageUrl(
  url: string,
  options?: ImageOptimizationOptions,
): string {
  // Return as-is if no options or not an image path
  if (!options || !url || !url.startsWith("/images/")) {
    return url;
  }

  const params = new URLSearchParams();

  if (options.width) {
    params.set("w", String(Math.min(options.width, 2000)));
  }

  if (options.height) {
    params.set("h", String(Math.min(options.height, 2000)));
  }

  if (options.quality) {
    params.set("q", String(Math.min(Math.max(options.quality, 1), 100)));
  }

  if (options.format) {
    params.set("f", options.format);
  }

  if (options.fit) {
    params.set("fit", options.fit);
  }

  const queryString = params.toString();
  return queryString ? `${url}?${queryString}` : url;
}

// Local storage for hints
export function getRevealedHints(missionId: number): {
  hint1: boolean;
  hint2: boolean;
} {
  const stored = localStorage.getItem(`mission-hints-${missionId}`);
  if (stored) {
    return JSON.parse(stored);
  }
  return { hint1: false, hint2: false };
}

export function revealHint(missionId: number, hintNumber: 1 | 2): void {
  const current = getRevealedHints(missionId);
  if (hintNumber === 1) {
    current.hint1 = true;
  } else {
    current.hint2 = true;
  }
  localStorage.setItem(`mission-hints-${missionId}`, JSON.stringify(current));
}
