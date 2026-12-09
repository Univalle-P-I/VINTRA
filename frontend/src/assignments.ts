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

/**
 * Igual que `hasAvailableWindowCovering` del backend: una sola ventana
 * disponible debe cubrir todo el intervalo. Si no, `POST /assignments`
 * responde 409.
 */
export function availabilityCovers(
  windows: readonly { startAt: string; endAt: string; isAvailable: boolean }[],
  startAt: string,
  endAt: string,
): boolean {
  const start = Date.parse(startAt)
  const end = Date.parse(endAt)
  return start < end && windows.some((w) => w.isAvailable && Date.parse(w.startAt) <= start && Date.parse(w.endAt) >= end)
}

/** Acciones de estado que permite el backend desde cada estado (`assertAssignmentStatusTransition`). */
export const STATUS_ACTIONS: Record<AssignmentStatus, { to: AssignmentStatus; label: string }[]> = {
  SCHEDULED: [{ to: "IN_PROGRESS", label: "Iniciar" }, { to: "CANCELLED", label: "Cancelar" }],
  IN_PROGRESS: [{ to: "COMPLETED", label: "Finalizar" }, { to: "CANCELLED", label: "Cancelar" }],
  COMPLETED: [],
  CANCELLED: [],
}
