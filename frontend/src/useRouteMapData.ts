import { useMemo } from "react"
import type { Feature, FeatureCollection } from "geojson"
import { routesApi } from "./api/resources"
import { useApiQuery } from "./api/useApiQuery"
import { NO_MAP_DATA } from "./mapData"
import type { MapData } from "./mapData"

function toCollection(items: { name: string; code?: string; geom: object }[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: items.map((item) => ({
      type: "Feature",
      geometry: item.geom,
      properties: { name: item.name, detail: item.code ?? "" },
    }) as Feature),
  }
}

/** Dibuja las rutas conocidas sin llamar al endpoint de posiciones todavía pendiente. */
export function useRouteMapData() {
  const macros = useApiQuery(routesApi.listMacroroutes)
  const micros = useApiQuery(() => routesApi.listMicroroutes())
  const neighborhoods = useApiQuery(routesApi.listNeighborhoods)
  const data = useMemo<MapData>(() => ({
    ...NO_MAP_DATA,
    macroroutes: toCollection(macros.data ?? []),
    microroutes: toCollection(micros.data ?? []),
    neighborhoods: toCollection(neighborhoods.data ?? []),
  }), [macros.data, micros.data, neighborhoods.data])
  const error = macros.error ?? micros.error ?? neighborhoods.error
  const loading = macros.loading || micros.loading || neighborhoods.loading
  const reload = () => { macros.reload(); micros.reload(); neighborhoods.reload() }
  return { data, error, loading, reload }
}
