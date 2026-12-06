import { isPendingService } from "./api/client"
import type { ApiError } from "./api/client"

/**
 * Cifra calculada a partir de una consulta. Si la consulta todavía carga, falló
 * o su servicio está pendiente, el valor es `null` (la cifra muestra "—") y la
 * nota explica por qué, en lugar de mostrar un 0 engañoso.
 */
export function figureFrom<T>(
  query: { data: T | undefined; error: ApiError | null },
  count: (data: T) => number,
): { value: number | null; note?: string } {
  if (query.data !== undefined) return { value: count(query.data) }
  if (query.error) return { value: null, note: isPendingService(query.error) ? "Servicio pendiente" : "No se pudo cargar" }
  return { value: null, note: "Cargando…" }
}
