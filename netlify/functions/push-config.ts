import { errorResponse, json } from "../lib/http";
import { pushServices } from "../lib/push";

/**
 * Which push services the server can send through: { web, ios, android }.
 * The apps only offer notifications when theirs is configured. Public, like
 * the VAPID public key: it only says whether each one is set up.
 */
export default async (req: Request) => {
  if (req.method !== "GET") {
    return errorResponse(405, "Method not allowed");
  }
  return json(pushServices(), 200, { "Cache-Control": "no-store" });
};
