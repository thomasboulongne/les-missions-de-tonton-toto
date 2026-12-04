/**
 * Who uses this copy of the Android or iOS app: the nephew ("kid") or Thomas
 * ("admin"). An app has no address bar to type /admin in, so the app asks on
 * its first launch, and Thomas's copy then opens on the admin page.
 */
export type AppUser = "kid" | "admin";

const APP_USER_KEY = "appUser";

export function getAppUser(): AppUser | null {
  try {
    const user = localStorage.getItem(APP_USER_KEY);
    return user === "kid" || user === "admin" ? user : null;
  } catch {
    return null;
  }
}

/** null: ask again. */
export function setAppUser(user: AppUser | null): void {
  if (user) localStorage.setItem(APP_USER_KEY, user);
  else localStorage.removeItem(APP_USER_KEY);
}

/** The page the app opens on: Thomas's copy opens on the admin page. */
export function startPath(user: AppUser | null): string {
  return user === "admin" ? "/admin" : "/";
}
