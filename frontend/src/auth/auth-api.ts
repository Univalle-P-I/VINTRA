import { apiRequest, isPendingService } from "../api/client"
import type { AuthSession, AuthUser, UserRole } from "../api/types"
import type { Role } from "../domain"
import { clearTokens, readTokens, saveTokens } from "./session-store"

export type { AuthUser }

let currentUserRequest: Promise<AuthUser | null> | null = null

/**
 * Equivalencia acordada en el contrato: ADMIN → admin, OP → ops, DRIVER → driver.
 * Si una cuenta tiene varios perfiles, se usa el de mayor alcance.
 */
const ROLE_PRIORITY: [UserRole, Role][] = [
  ["ADMIN", "admin"],
  ["OP", "ops"],
  ["DRIVER", "driver"],
]

export function uiRoleFor(roles: UserRole[]): Role | null {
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
  currentUserRequest ??= apiRequest<AuthUser>("/auth/me")
    .catch((error: unknown) => {
      // /auth/me puede no estar publicado todavía; eso no invalida los tokens.
      if (isPendingService(error)) return null
      throw error
    })
    .finally(() => { currentUserRequest = null })
  return currentUserRequest
}

/** Cierra la sesión local. El contrato marca POST /auth/logout como pendiente. */
export async function logout(): Promise<void> {
  clearTokens()
}
