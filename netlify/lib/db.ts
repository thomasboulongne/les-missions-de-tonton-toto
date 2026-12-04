import { neon } from "@neondatabase/serverless";

/**
 * The Neon database, over HTTP (no connection to open or pool to manage).
 * Netlify's Neon integration sets DATABASE_URL; Netlify DB sets
 * NETLIFY_DATABASE_URL.
 */
export function db() {
  const url = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL (or NETLIFY_DATABASE_URL) is not set");
  }
  return neon(url);
}
