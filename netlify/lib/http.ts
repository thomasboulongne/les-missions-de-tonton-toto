/**
 * Small helpers shared by the Netlify Functions.
 *
 * The app and its functions are served from the same origin, so no CORS
 * headers are sent: browsers on other sites cannot read the API.
 */

const JSON_HEADERS = { "Content-Type": "application/json" };

export function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

export function errorResponse(status: number, error: string): Response {
  return json({ error }, status);
}

/**
 * Log the real error server-side and return a generic message, so database
 * or library details never reach the browser.
 */
export function serverError(scope: string, error: unknown): Response {
  console.error(`[${scope}]`, error);
  return errorResponse(500, "Internal server error");
}

export class BadRequestError extends Error {}

/** Parse a JSON body, turning malformed JSON into a 400 instead of a 500. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new BadRequestError("Invalid JSON body");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new BadRequestError("Expected a JSON object");
  }
  return body as Record<string, unknown>;
}

/**
 * Run a handler and map thrown errors to responses: validation errors
 * become 400s, anything else a generic 500.
 */
export async function handle(
  scope: string,
  fn: () => Promise<Response>,
): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof BadRequestError) {
      return errorResponse(400, error.message);
    }
    return serverError(scope, error);
  }
}
