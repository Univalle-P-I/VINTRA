import type { User, UserRole } from "./api/types"

export const ROLE_LABEL: Record<UserRole, string> = { ADMIN: "Administrador", OP: "Jefe de operaciones", DRIVER: "Conductor" }
export const ROLES = Object.keys(ROLE_LABEL) as UserRole[]

/**
 * Una cuenta puede ingresar solo si su registro está activo (`isActive`) y su
 * estado es `ACTIVE` (`userStatus`); el backend valida ambos al iniciar sesión.
 */
export const canSignIn = (user: Pick<User, "isActive" | "userStatus">) => user.isActive && user.userStatus === "ACTIVE"

export const fullName = (user: Pick<User, "firstName" | "lastName">) => `${user.firstName} ${user.lastName}`

/** `GET /users` devuelve un solo rol por cuenta: el primer perfil activo. Puede venir vacío si no tiene ninguno. */
export const roleLabel = (role: UserRole | null | undefined) => (role ? ROLE_LABEL[role] : "Sin rol activo")

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
