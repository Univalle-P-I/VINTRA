/**
 * Tipos y utilidades propias de la interfaz. Los datos de negocio (vehículos,
 * personal, rutas, asignaciones…) usan los tipos generados desde el contrato:
 * ver `api/types.ts`.
 */

/** Roles de la interfaz. Equivalen a los del contrato v1: ADMIN, OP y DRIVER. */
export type Role = "admin" | "ops" | "driver"

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrador",
  ops: "Jefe de operaciones",
  driver: "Conductor",
}

/** Placa en el formato canónico del contrato: sin espacios y en mayúsculas. */
export const normalizePlate = (plate: string) => plate.replace(/\s/g, "").toUpperCase()

/** Fecha local en formato YYYY-MM-DD, consistente con los campos de fecha. */
export function localDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}
