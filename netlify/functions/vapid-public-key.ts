import { errorResponse, json } from "../lib/http";
import { isPushConfigured } from "../lib/push";

// The VAPID public key is public by design: browsers need it to subscribe.
export default async (req: Request) => {
  if (req.method !== "GET") {
    return errorResponse(405, "Method not allowed");
  }

  // Without all three VAPID variables the server cannot send anything, so
  // the app should not offer notifications at all.
  if (!isPushConfigured()) {
    return errorResponse(503, "Push notifications are not configured");
  }
  return json({ publicKey: process.env.VAPID_PUBLIC_KEY });
};
