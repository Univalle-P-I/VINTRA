import type { Assignment } from "./domain"

const overlaps = (a: Assignment, b: Assignment) => a.startAt < b.endAt && b.startAt < a.endAt

/** Una cuadrilla o un vehículo no pueden estar en dos asignaciones a la vez. */
export function findConflicts(list: Assignment[]) {
  const out = new Map<string, string>()
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    if (!overlaps(a, b)) return
    if (a.vehicle === b.vehicle) { out.set(a.id, "Vehículo repetido"); out.set(b.id, "Vehículo repetido") }
    if (a.crew === b.crew) { out.set(a.id, "Cuadrilla repetida"); out.set(b.id, "Cuadrilla repetida") }
  }))
  return out
}

