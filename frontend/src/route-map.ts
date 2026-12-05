import { useMemo } from "react"
import type { Feature, FeatureCollection } from "geojson"
import { isPendingService } from "./api/client"
import type { ApiError } from "./api/client"
import { operationsApi, routesApi } from "./api/resources"
import { useApiQuery } from "./api/useApiQuery"
import { NO_MAP_DATA } from "./mapData"
import type { MapData } from "./mapData"

/** Convierte registros con `geom` del backend en una colección para el mapa. */
export function toCollection(items: { name: string; code?: string; geom: object }[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: items.map((item) => ({
      type: "Feature",
      geometry: item.geom,
      properties: { name: item.name, detail: item.code ?? "" },
    }) as Feature),
  }
}

/** Trazados de macrorrutas, microrrutas y barrios desde sus endpoints (sin posiciones). */
export function useRouteMapData() {
  const macros = useApiQuery(routesApi.listMacroroutes)
  const micros = useApiQuery(() => routesApi.listMicroroutes())
  const barrios = useApiQuery(routesApi.listNeighborhoods)
  const data = useMemo<MapData>(() => ({
    ...NO_MAP_DATA,
    macroroutes: toCollection(macros.data ?? []),
    microroutes: toCollection(micros.data ?? []),
    neighborhoods: toCollection(barrios.data ?? []),
  }), [macros.data, micros.data, barrios.data])
  return { data, macros, micros, barrios }
}

export type OperationalMap = {
  data: MapData
  /** `true` cuando los datos vienen de `GET /map-data` (incluye posiciones). */
  live: boolean
  loading: boolean
  /** Error real de carga; un servicio pendiente (404) no cuenta como error. */
  error: ApiError | null
  reload: () => void
}

/**
 * Mapa operativo: `GET /map-data` (rutas, barrios y posiciones). Mientras el
 * backend no lo publique, dibuja al menos los trazados de las rutas. Si una
 * consulta falla por otro motivo, lo informa para mostrar el error con la
 * opción de reintentar, en lugar de un mapa vacío que parezca "sin datos".
 */
export function useOperationalMapData(): OperationalMap {
  const mapData = useApiQuery(operationsApi.getMapData)
  const routes = useRouteMapData()
  if (mapData.data) return { data: mapData.data, live: true, loading: false, error: null, reload: mapData.reload }
  if (mapData.error && isPendingService(mapData.error)) {
    const parts = [routes.macros, routes.micros, routes.barrios]
    const failed = parts.find((part) => part.error && part.data === undefined)
    return {
      data: routes.data,
      live: false,
      loading: parts.some((part) => part.data === undefined && !part.error),
      error: failed?.error ?? null,
      reload: () => parts.forEach((part) => part.reload()),
    }
  }
  return { data: NO_MAP_DATA, live: false, loading: !mapData.error, error: mapData.error, reload: mapData.reload }
}
