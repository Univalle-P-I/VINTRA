import { lazy, Suspense } from "react"
import type { MapData } from "./mapData"

const RouteMap = lazy(() => import("./RouteMap"))

/** Carga diferida del mapa: Leaflet solo se descarga cuando se muestra. */
export default function MapView({ data, label, draftPoints, draftLines, activeDraftLine, onMapPoint, onMoveMapPoint }: { data?: MapData; label?: string; draftPoints?: [number, number][]; draftLines?: [number, number][][]; activeDraftLine?: number; onMapPoint?: (point: [number, number]) => void; onMoveMapPoint?: (lineIndex: number, pointIndex: number, point: [number, number]) => void }) {
  return (
    <Suspense fallback={<div aria-busy="true" aria-label="Cargando mapa" className="skeleton" style={{ height: 360 }} />}>
      <RouteMap data={data} label={label} draftPoints={draftPoints} draftLines={draftLines} activeDraftLine={activeDraftLine} onMapPoint={onMapPoint} onMoveMapPoint={onMoveMapPoint} />
    </Suspense>
  )
}
