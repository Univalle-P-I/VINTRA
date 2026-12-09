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

/** Solicita por correo un enlace de restablecimiento, sin exponer si la cuenta existe. */
export async function requestPasswordReset(email: string): Promise<void> {
  await apiRequest<void>("/auth/password-reset-requests", {
    method: "POST",
    body: { email: email.trim().toLowerCase() },
    auth: false,
  })
}

/** Establece una contraseña con el token de un solo uso recibido por correo. */
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiRequest<void>("/auth/password-resets", {
    method: "POST",
    body: { token, newPassword },
    auth: false,
  })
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

/**
 * `PATCH /auth/password`. El backend exige la contraseña actual, revoca las
 * demás sesiones de la cuenta y mantiene la actual. Una contraseña actual
 * incorrecta responde 401.
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiRequest<void>("/auth/password", { method: "PATCH", body: { currentPassword, newPassword } })
}

/** Revoca la sesión en el servidor y siempre limpia los tokens locales. */
export async function logout(): Promise<void> {
  try {
    await apiRequest<void>("/auth/logout", { method: "POST" })
  } finally {
    clearTokens()
  }
}
