import type {
  Mission,
  MissionWithSubmissions,
  Submission,
  SubmissionWithMission,
  CreateMissionInput,
  CreateSubmissionInput,
  ReviewSubmissionInput,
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
  method: "POST" | "PATCH" | "DELETE",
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

export function getAllMissions(): Promise<MissionWithSubmissions[]> {
  return request<MissionWithSubmissions[]>("missions");
}

export function getMission(id: number): Promise<MissionWithSubmissions> {
  return request<MissionWithSubmissions>(`missions?id=${id}`);
}

export function createMission(data: CreateMissionInput): Promise<Mission> {
  return request<Mission>("missions", jsonBody("POST", data));
}

export function updateMission(
  id: number,
  data: Partial<CreateMissionInput>,
): Promise<Mission> {
  return request<Mission>("missions", jsonBody("PATCH", { id, ...data }));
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
): Promise<SubmissionWithMission> {
  return request<SubmissionWithMission>(
    "submissions",
    jsonBody("PATCH", { id, ...data }),
  );
}

export function getUnreadReviews(
  since: string,
): Promise<SubmissionWithMission[]> {
  return request<SubmissionWithMission[]>(
    `submissions?reviewed_since=${encodeURIComponent(since)}`,
  );
}

// Media Upload API (images and videos)
export interface UploadResponse {
  success: boolean;
  url: string;
  key: string;
}

export async function uploadImage(file: File): Promise<string> {
  return uploadMedia(file);
}

export async function uploadMedia(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await request<UploadResponse>("upload", {
    method: "POST",
    body: formData,
  });
  return data.url;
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
