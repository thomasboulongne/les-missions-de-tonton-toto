import { errorResponse, json } from "../lib/http";

// The VAPID public key is public by design: browsers need it to subscribe.
export default async (req: Request) => {
  if (req.method !== "GET") {
    return errorResponse(405, "Method not allowed");
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey) {
    return errorResponse(500, "VAPID public key not configured");
  }
  return json({ publicKey });
};
