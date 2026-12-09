import type { Assignment, Vehicle, VehicleStatus, VehicleType } from "./api/types"

export const STATUS_TONE: Record<VehicleStatus, "ok" | "info" | "warn" | "danger"> = {
  AVAILABLE: "ok", IN_USE: "info", MAINTENANCE: "warn", OUT_OF_SERVICE: "danger",
}
/** Respaldo si `GET /vehicles/statuses` aún no respondió; los textos reales vienen de la API. */
export const FALLBACK_LABEL: Record<VehicleStatus, string> = {
  AVAILABLE: "Disponible", IN_USE: "En servicio", MAINTENANCE: "En mantenimiento", OUT_OF_SERVICE: "Fuera de servicio",
}
export const STATUSES = Object.keys(STATUS_TONE) as VehicleStatus[]
/** Regla del contrato: seis caracteres entre letras mayúsculas, dígitos o guion. */
export const PLATE_PATTERN = /^[A-Z0-9-]{6}$/
export const FIELD_MESSAGES: Record<string, string> = {
  plate: "La placa debe tener 6 caracteres: letras, números o guion.",
  vehicleTypeId: "Selecciona un tipo de vehículo.",
  capacityKg: "Indica la capacidad en kg (cero o más).",
  capacityYd3: "Indica la capacidad en yd³ (cero o más).",
  reason: "Describe el motivo con 5 a 500 caracteres.",
  vehicleStatus: "Ese cambio de estado no está permitido.",
  code: "El código admite de 1 a 30 caracteres.",
  name: "El nombre admite de 1 a 100 caracteres.",
}

export const toCapacity = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(",", ".")))

export function validReason(reason: string): string | undefined {
  const length = reason.trim().length
  if (length < 5) return "Describe el motivo con al menos 5 caracteres."
  if (length > 500) return "El motivo admite máximo 500 caracteres."
  return undefined
}

/** Tipos para elegir en un formulario: los activos y, si ya está asignado, el tipo actual aunque esté inactivo. */
export function selectableTypes(types: readonly VehicleType[], currentId?: string): VehicleType[] {
  return types.filter((t) => t.isActive || t.id === currentId)
}

/** Cuántos vehículos (de los cargados) usan cada tipo. */
export function vehiclesPerType(vehicles: readonly Vehicle[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const v of vehicles) counts.set(v.vehicleTypeId, (counts.get(v.vehicleTypeId) ?? 0) + 1)
  return counts
}

/** Separa las asignaciones de un vehículo en próximas (orden ascendente) y anteriores (más reciente primero). */
export function splitByNow(assignments: readonly Assignment[], now = Date.now()) {
  const active = assignments.filter((a) => a.isActive)
  const upcoming = active.filter((a) => Date.parse(a.scheduledEndAt) >= now)
    .sort((a, b) => Date.parse(a.scheduledStartAt) - Date.parse(b.scheduledStartAt))
  const past = active.filter((a) => Date.parse(a.scheduledEndAt) < now)
    .sort((a, b) => Date.parse(b.scheduledStartAt) - Date.parse(a.scheduledStartAt))
  return { upcoming, past }
}
