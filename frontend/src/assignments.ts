import type { AssignmentStatus } from "./api/types"

/** Textos y tonos de `AssignmentStatus` del contrato. */
export const STATUS_LABEL: Record<AssignmentStatus, string> = {
  SCHEDULED: "Programada", IN_PROGRESS: "En curso", COMPLETED: "Completada", CANCELLED: "Cancelada",
}
export const STATUS_TONE: Record<AssignmentStatus, "ok" | "info" | "warn" | "neutral"> = {
  SCHEDULED: "info", IN_PROGRESS: "warn", COMPLETED: "ok", CANCELLED: "neutral",
}
/** Hallazgos que calcula el backend; se aceptan códigos nuevos sin romper la tabla. */
export const CONFLICT_LABEL: Record<string, string> = {
  CREW_OVERLAP: "Cuadrilla repetida",
  VEHICLE_OVERLAP: "Vehículo repetido",
  DRIVER_OVERLAP: "Conductor repetido",
  MICROROUTE_OVERLAP: "Microrruta repetida",
}

/** Día local (YYYY-MM-DD) → intervalo [00:00, 00:00 del día siguiente) en ISO 8601. */
export function dayRange(date: string): { from: string; to: string } {
  const [y, m, d] = date.split("-").map(Number)
  return { from: new Date(y, m - 1, d).toISOString(), to: new Date(y, m - 1, d + 1).toISOString() }
}
