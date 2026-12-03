import { apiRequest } from "../api/client"
import type { Role } from "../domain"
import { clearTokens, readTokens, saveTokens } from "./session-store"

/** Roles del backend (enum `user_role`). */
export type ApiRole = "ADMIN" | "OP" | "DRIVER"

/** `AuthUser` de docs/openapi.yaml. */
export type AuthUser = {
  id: string
  firstName: string
  lastName: string
  roles: ApiRole[]
}

type AuthSession = { accessToken: string; refreshToken: string; user: AuthUser }

/**
 * Equivalencia acordada en el contrato: ADMIN → admin, OP → ops, DRIVER → driver.
 * Si una cuenta tiene varios perfiles, se usa el de mayor alcance.
 */
const ROLE_PRIORITY: [ApiRole, Role][] = [
  ["ADMIN", "admin"],
  ["OP", "ops"],
  ["DRIVER", "driver"],
]

export function uiRoleFor(roles: ApiRole[]): Role | null {
  return ROLE_PRIORITY.find(([apiRole]) => roles.includes(apiRole))?.[1] ?? null
}

/** Inicia sesión y guarda los tokens. Lanza `ApiError` si las credenciales fallan. */
export async function login(email: string, password: string): Promise<AuthUser> {
  const session = await apiRequest<AuthSession>("/auth/login", {
    method: "POST",
    body: { email: email.trim(), password },
    auth: false,
  })
  saveTokens({ accessToken: session.accessToken, refreshToken: session.refreshToken })
  return session.user
}

/** Recupera la cuenta de una sesión guardada (por ejemplo, al recargar la página). */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!readTokens()) return null
  return apiRequest<AuthUser>("/auth/me")
}

/** Cierra la sesión en el backend; los tokens locales se borran aunque falle. */
export async function logout(): Promise<void> {
  try {
    if (readTokens()) {
      await apiRequest<void>("/auth/logout", { method: "POST", retryOnUnauthorized: false })
    }
  } catch {
    // Si el backend no responde, la sesión local se cierra igual.
  } finally {
    clearTokens()
  }
}
