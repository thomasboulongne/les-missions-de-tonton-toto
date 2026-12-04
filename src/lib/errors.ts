import { ApiError } from "./api";

/** A short French explanation of why a request failed, for the admin page. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "ta session a expiré, reconnecte-toi.";
    if (error.status === 404) return "cet élément n'existe plus.";
    if (error.status >= 500) {
      return "le serveur a eu un problème, réessaie dans un instant.";
    }
    // Validation messages from the functions, e.g. "title is required".
    return error.message;
  }
  // fetch() rejects with a TypeError when the network is down.
  if (error instanceof TypeError) return "pas de connexion internet ?";
  return "erreur inconnue.";
}
