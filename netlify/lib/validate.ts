import { BadRequestError } from "./http";

/** A positive integer id, given as a number or a numeric string. */
export function requireId(value: unknown, field = "id"): number {
  const id = typeof value === "string" ? Number(value) : value;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    throw new BadRequestError(`${field} must be a positive integer`);
  }
  return id;
}

export function requireString(
  value: unknown,
  field: string,
  maxLength = 10_000,
): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new BadRequestError(`${field} is required`);
  }
  if (value.length > maxLength) {
    throw new BadRequestError(`${field} is too long (max ${maxLength})`);
  }
  return value.trim();
}

/** Empty, null and undefined all become null. */
export function optionalString(
  value: unknown,
  field: string,
  maxLength = 10_000,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  return requireString(value, field, maxLength);
}

export function stringArray(
  value: unknown,
  field: string,
  { maxItems = 50, maxLength = 1_000 } = {},
): string[] {
  if (!Array.isArray(value)) {
    throw new BadRequestError(`${field} must be a list`);
  }
  if (value.length > maxItems) {
    throw new BadRequestError(`${field} has too many items (max ${maxItems})`);
  }
  return value.map((item, index) =>
    requireString(item, `${field}[${index}]`, maxLength),
  );
}

export function oneOf<T extends string>(
  value: unknown,
  field: string,
  options: readonly T[],
): T {
  if (typeof value !== "string" || !options.includes(value as T)) {
    throw new BadRequestError(`${field} must be one of: ${options.join(", ")}`);
  }
  return value as T;
}

// Media uploaded through the app is served from /images/...; https links
// are allowed for anything added by hand. Anything else (javascript:,
// data:, relative paths with "..") is rejected.
const LOCAL_MEDIA = /^\/images\/[A-Za-z0-9._\-/]+$/;

export function optionalMediaUrl(value: unknown, field: string): string | null {
  const url = optionalString(value, field, 2_000);
  if (url === null) return null;
  if (LOCAL_MEDIA.test(url) && !url.includes("..")) return url;
  try {
    if (new URL(url).protocol === "https:") return url;
  } catch {
    // fall through
  }
  throw new BadRequestError(
    `${field} must be an uploaded file or an https link`,
  );
}

export function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new BadRequestError(`${field} must be true or false`);
  }
  return value;
}

/** A list of distinct ids, e.g. missions in a new order. */
export function idList(
  value: unknown,
  field: string,
  maxItems = 1_000,
): number[] {
  if (!Array.isArray(value)) {
    throw new BadRequestError(`${field} must be a list`);
  }
  if (value.length > maxItems) {
    throw new BadRequestError(`${field} has too many items (max ${maxItems})`);
  }
  const ids = value.map((item, index) => requireId(item, `${field}[${index}]`));
  if (new Set(ids).size !== ids.length) {
    throw new BadRequestError(`${field} lists an id twice`);
  }
  return ids;
}

/** A whole number from 0 to `max`, or null when left out. */
export function optionalCount(
  value: unknown,
  field: string,
  max: number,
): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new BadRequestError(`${field} must be a whole number`);
  }
  if (value < 0 || value > max) {
    throw new BadRequestError(`${field} must be from 0 to ${max}`);
  }
  return value;
}
