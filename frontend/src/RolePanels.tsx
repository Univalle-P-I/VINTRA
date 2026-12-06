import { useState } from "react"
import { Badge, EmptyState, PageHeading, Section } from "./ui"
import { operationsApi } from "./api/resources"
import type { Assignment } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { LoadError, LoadingBlock, PendingService, QueryView } from "./QueryFeedback"
import { STATUS_LABEL } from "./assignments"
import { useOperationalMapData } from "./route-map"
import type { OperationalMap } from "./route-map"
import { localDateKey } from "./domain"
import MapView from "./MapView"

const time = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })

/** Vista de mapa a pantalla completa para administración y jefatura (`GET /map-data`). */
export function MapPage() {
  const map = useOperationalMapData()
  return <>
    <PageHeading
      title="Mapa"
      description={map.live ? "Territorio de Buenaventura con las rutas y posiciones registradas." : "Territorio de Buenaventura con los trazados de las rutas. Las posiciones en vivo llegarán con GET /map-data."}
    />
    <OperationalMapView map={map} label="Mapa operativo de Buenaventura" />
  </>
}

/**
 * Mapa operativo con sus estados: si la carga falla, muestra el error y el
 * botón para reintentar en lugar de un mapa vacío; mientras carga, lo indica.
 */
export function OperationalMapView({ map, label }: { map: OperationalMap; label: string }) {
  if (map.error) return <LoadError error={map.error} onRetry={map.reload} what="los datos del mapa" />
  if (map.loading) return <LoadingBlock label="Cargando los datos del mapa" />
  return <MapView data={map.data} label={label} />
}

/** Conductor: solo lo necesario para ejecutar su recorrido (`GET /assignments/me`). */
export function DriverPanel() {
  const [today] = useState(() => localDateKey())
  const query = useApiQuery(() => operationsApi.myAssignments(today), today)

  return <>
    <PageHeading title="Mi recorrido" description="Tu asignación de hoy: microrruta, horario y vehículo." />
    <Section title="Asignación de hoy">
      <QueryView query={query} what="tu asignación" pending={<PendingService title="Tu recorrido aún no está disponible" operations={["GET /assignments/me"]} />}>
        {(items) => items.length
          ? <div style={{ display: "grid", gap: 12 }}>{items.map((a) => <AssignmentCard assignment={a} key={a.id} />)}</div>
          : <EmptyState title="No se encontró una asignación para hoy">
              <p>Cuando el jefe de operaciones te asigne una microrruta, aquí verás la cuadrilla, el vehículo y el horario. Si esperabas una asignación, consúltalo con tu jefe de operaciones.</p>
            </EmptyState>}
      </QueryView>
    </Section>
    <Section title="Mapa de Buenaventura" subtitle="El trazado de tu microrruta se mostrará cuando el servicio de seguimiento lo entregue al conductor.">
      <MapView label="Mapa de mi recorrido en Buenaventura" />
    </Section>
  </>
}

function AssignmentCard({ assignment: a }: { assignment: Assignment }) {
  return (
    <div className="panel">
      <strong>{a.microroute?.name ?? "Microrruta"}</strong>
      <p className="muted">{time(a.scheduledStartAt)} – {time(a.scheduledEndAt)} · Vehículo {a.vehicle?.plate ?? "—"} · {a.crew?.name ?? "Sin cuadrilla"}</p>
      <Badge tone="info">{STATUS_LABEL[a.assignmentStatus]}</Badge>
    </div>
  )
}
