import type { components } from "./api/schema"

export type MultiLineString = components["schemas"]["MultiLineString"]
type Position = [number, number]

export type GeometryResult = { ok: true; geometry: MultiLineString } | { ok: false; error: string }

const fail = (error: string): GeometryResult => ({ ok: false, error })

function isPosition(value: unknown): value is Position {
  return Array.isArray(value) && value.length >= 2 &&
    typeof value[0] === "number" && typeof value[1] === "number" &&
    Number.isFinite(value[0]) && Number.isFinite(value[1])
}

/** Extrae las líneas de un objeto GeoJSON; devuelve `null` si no contiene líneas. */
function linesOf(value: unknown): unknown[] | null {
  if (typeof value !== "object" || value === null) return null
  const obj = value as { type?: unknown; coordinates?: unknown; geometry?: unknown; features?: unknown }
  switch (obj.type) {
    case "LineString": return [obj.coordinates]
    case "MultiLineString": return Array.isArray(obj.coordinates) ? obj.coordinates : null
    case "Feature": return linesOf(obj.geometry)
    case "FeatureCollection": {
      if (!Array.isArray(obj.features)) return null
      const all: unknown[] = []
      for (const feature of obj.features) {
        const lines = linesOf(feature)
        if (!lines) return null
        all.push(...lines)
      }
      return all
    }
    default: return null
  }
}

/**
 * Convierte el texto GeoJSON que pega el usuario en el `MultiLineString` que
 * exige el contrato (EPSG:4326, [longitud, latitud]). Acepta LineString,
 * MultiLineString, Feature o FeatureCollection de líneas.
 */
export function parseRouteGeometry(text: string): GeometryResult {
  if (!text.trim()) return fail("Pega el trazado de la ruta en formato GeoJSON.")

  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return fail("El texto no es un JSON válido.")
  }

  const lines = linesOf(value)
  if (!lines || lines.length === 0) return fail("El GeoJSON debe contener líneas (LineString o MultiLineString).")

  const coordinates: Position[][] = []
  for (const line of lines) {
    if (!Array.isArray(line) || line.length < 2 || !line.every(isPosition)) {
      return fail("Cada línea necesita al menos dos puntos con longitud y latitud numéricas.")
    }
    const points = line.map(([lng, lat]) => [lng, lat] as Position)
    if (points.some(([lng, lat]) => lng < -180 || lng > 180 || lat < -90 || lat > 90)) {
      return fail("Hay coordenadas fuera de rango. Usa [longitud, latitud] en grados (EPSG:4326).")
    }
    coordinates.push(points)
  }

  return { ok: true, geometry: { type: "MultiLineString", coordinates } }
}
