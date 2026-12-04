import type { PushResult, SavedMission } from "../types";

/** What the nephew will notice, in words for Thomas. */
function reach(notification: PushResult): string {
  switch (notification.status) {
    case "sent":
      return notification.devices > 1
        ? `📲 Ton neveu a été prévenu sur ${notification.devices} appareils.`
        : "📲 Ton neveu a été prévenu.";
    case "no-devices":
      return "Ton neveu n'a pas activé les notifications : il le verra en ouvrant l'app.";
    case "failed":
      return "La notification n'est pas partie : il le verra en ouvrant l'app.";
    case "off":
      return "Les notifications ne sont pas configurées : il le verra en ouvrant l'app.";
  }
}

export function describeReview(notification: PushResult | null): string {
  return notification ? `✅ Enregistré. ${reach(notification)}` : "✅ Enregistré.";
}

/** After Thomas creates a mission (`done`) or publishes a draft. */
export function describeNewMission(
  mission: SavedMission,
  done = "✅ Mission créée.",
): string {
  if (mission.is_draft) {
    return "📝 Brouillon enregistré. Ton neveu ne le verra pas tant que tu ne l'auras pas publié.";
  }
  if (!mission.is_current) {
    return `${done} Ton neveu la verra quand il aura terminé les missions qui passent avant.`;
  }
  return mission.notification ? `${done} ${reach(mission.notification)}` : done;
}

export function describePublished(mission: SavedMission): string {
  return describeNewMission(mission, "🚀 Mission publiée.");
}
