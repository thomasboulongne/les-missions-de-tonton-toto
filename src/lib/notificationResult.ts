import type { CreatedMission, PushResult } from "../types";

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

export function describeNewMission(mission: CreatedMission): string {
  if (!mission.is_current) {
    return "✅ Mission créée. Ton neveu la verra quand il aura terminé sa mission en cours.";
  }
  return mission.notification
    ? `✅ Mission créée. ${reach(mission.notification)}`
    : "✅ Mission créée.";
}
