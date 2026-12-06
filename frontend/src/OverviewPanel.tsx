import { useState } from "react"
import { Button, EmptyState, PageHeading, Section } from "./ui"
import { fleetApi, operationsApi, peopleApi, routesApi } from "./api/resources"
import { useApiQuery } from "./api/useApiQuery"
import { PendingQueryView } from "./QueryFeedback"
import { localDateKey } from "./domain"
import type { Role } from "./domain"
import type { ScreenId } from "./navigation"
import ConnectionStatus from "./ConnectionStatus"

function Metric({ label, value, detail }: { label: string; value: number | undefined; detail?: string }) {
  return <div className="figure">
    <strong aria-label={`${label}: ${value ?? "sin dato"}`}>{value ?? "—"}</strong>
    <span>{label}</span>
    <span className="figure-note">{value === undefined ? detail ?? "Cargando…" : detail}</span>
  </div>
}

const queryNote = (query: { error: { status: number } | null }) =>
  query.error ? (query.error.status === 404 ? "Servicio pendiente" : "No se pudo cargar") : undefined

const ALERTS: Record<string, { text: string; screen: ScreenId; cta: string }> = {
  ASSIGNMENT_CONFLICT: { text: "Asignaciones con conflictos", screen: "operations", cta: "Revisar asignaciones" },
  VEHICLE_UNAVAILABLE: { text: "Vehículos no disponibles", screen: "fleet", cta: "Ver flota" },
  MICROROUTE_WITHOUT_SCHEDULE: { text: "Microrrutas sin horario", screen: "routes", cta: "Programar horarios" },
}

export default function OverviewPanel({ role, onNavigate }: { role: Role; onNavigate: (id: ScreenId) => void }) {
  const [today] = useState(() => localDateKey())
  const summary = useApiQuery(() => operationsApi.getDashboardSummary(today), today)
  const vehicles = useApiQuery(fleetApi.listVehicles)
  const crews = useApiQuery(peopleApi.listCrews)
  const microroutes = useApiQuery(() => routesApi.listMicroroutes())
  const available = vehicles.data?.filter((vehicle) => vehicle.isAssignable).length

  return <>
    <PageHeading
      title="Resumen"
      description={role === "admin" ? "Qué está pasando en la operación y qué necesita tu atención." : "Estado de la operación del día y asignaciones por revisar."}
    />

    <div className="figures">
      <Metric label="Vehículos disponibles" value={available} detail={vehicles.data ? `de ${vehicles.data.length} registrados` : queryNote(vehicles)} />
      <Metric label="Cuadrillas" value={crews.data?.length} detail={queryNote(crews) ?? "registradas"} />
      <Metric label="Microrrutas" value={microroutes.data?.length} detail={queryNote(microroutes) ?? "registradas"} />
    </div>
    {(vehicles.error || crews.error || microroutes.error) && <div className="attention" role="alert">
      <strong>No se pudieron cargar algunos contadores</strong>
      <span>Los valores con error se muestran como “—”. Revisa los módulos de Flota, Personal y Rutas.</span>
    </div>}

    <Section title="Resumen de operación" subtitle="Asignaciones de hoy y alertas calculadas por el backend.">
      <PendingQueryView query={summary} what="el resumen de operación" title="El resumen de operación está pendiente en el backend" operations={["GET /dashboard/summary"]}>
        {(data) => <>
          <div className="figures">
            <Metric label="Asignaciones de hoy" value={data.assignmentsToday} detail={data.serviceDate} />
            <Metric label="Vehículos disponibles" value={data.vehiclesAvailable} />
            <Metric label="Cuadrillas" value={data.crews} />
            <Metric label="Microrrutas" value={data.microroutes} />
          </div>
          <Section title="Requiere atención">
            {data.alerts.filter((alert) => alert.count > 0).length
              ? data.alerts.filter((alert) => alert.count > 0).map((alert) => {
                const item = ALERTS[alert.code]
                return <div className="attention" key={alert.code}>
                  <strong>{alert.count} · {item?.text ?? "Alerta operativa"}</strong>
                  {item && <Button onClick={() => onNavigate(item.screen)}>{item.cta}</Button>}
                </div>
              })
              : <EmptyState title="Sin alertas operativas"><p>No se reportan conflictos ni recursos pendientes para esta fecha.</p></EmptyState>}
          </Section>
        </>}
      </PendingQueryView>
    </Section>

    {role === "admin" && (
      <Section title="Estado del sistema" subtitle="Comunicación entre la aplicación, la API y la base de datos.">
        <ConnectionStatus />
      </Section>
    )}
  </>
}
