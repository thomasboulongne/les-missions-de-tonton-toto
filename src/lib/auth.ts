import { jsonBody, request } from "./api";

export type Role = "admin" | "kid";

export interface Session {
  role: Role | null;
  /** False when FAMILY_CODE isn't set: the kid side is then open. */
  familyCodeRequired: boolean;
  /** False when ADMIN_PASSWORD isn't set: nobody can log in as admin. */
  adminConfigured: boolean;
}

export function getSession(): Promise<Session> {
  return request<Session>("auth", { signalAuthRequired: false });
}

export function loginWithFamilyCode(code: string): Promise<{ role: Role }> {
  return request<{ role: Role }>("auth", {
    ...jsonBody("POST", { kind: "kid", code }),
    signalAuthRequired: false,
  });
}

export function loginAsAdmin(password: string): Promise<{ role: Role }> {
  return request<{ role: Role }>("auth", {
    ...jsonBody("POST", { kind: "admin", password }),
    signalAuthRequired: false,
  });
}

export async function logout(): Promise<void> {
  await request("auth", {
    ...jsonBody("DELETE", {}),
    signalAuthRequired: false,
  });
}

export function canAccess(
  session: Session,
  access: "family" | "admin",
): boolean {
  if (access === "admin") return session.role === "admin";
  return session.role !== null || !session.familyCodeRequired;
}
