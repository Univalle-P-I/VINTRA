import { useMemo } from "react"
import type { Feature, FeatureCollection } from "geojson"
import { isPendingService } from "./api/client"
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

/**
 * Mapa operativo: `GET /map-data` (rutas, barrios y posiciones). Mientras el
 * backend no lo publique, dibuja al menos los trazados de las rutas.
 */
export function useOperationalMapData(): { data: MapData; live: boolean } {
  const mapData = useApiQuery(operationsApi.getMapData)
  const routes = useRouteMapData()
  if (mapData.data) return { data: mapData.data, live: true }
  if (mapData.error && isPendingService(mapData.error)) return { data: routes.data, live: false }
  return { data: NO_MAP_DATA, live: false }
}
