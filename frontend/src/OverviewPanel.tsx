import { useState } from "react"
import { Badge, Button, Figure, PageHeading, Section } from "./ui"
import { isPendingService } from "./api/client"
import { fleetApi, operationsApi, peopleApi, routesApi } from "./api/resources"
import type { DashboardSummary } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { LoadError, LoadingBlock, PendingService } from "./QueryFeedback"
import { figureFrom } from "./figures"
import { localDateKey } from "./domain"
import type { Role } from "./domain"
import type { ScreenId } from "./navigation"
import ConnectionStatus from "./ConnectionStatus"

type AlertCode = DashboardSummary["alerts"][number]["code"]
const ALERTS: Record<AlertCode, { text: (n: number) => string; go: ScreenId; cta: string }> = {
  ASSIGNMENT_CONFLICT: { text: (n) => `${n} asignación(es) con conductor, cuadrilla o vehículo repetido`, go: "operations", cta: "Revisar asignaciones" },
  VEHICLE_UNAVAILABLE: { text: (n) => `${n} vehículo(s) en mantenimiento o fuera de servicio`, go: "fleet", cta: "Ver flota" },
  MICROROUTE_WITHOUT_SCHEDULE: { text: (n) => `${n} microrruta(s) sin horario programado`, go: "routes", cta: "Programar horarios" },
}

export default function OverviewPanel({ role, onNavigate }: { role: Role; onNavigate: (id: ScreenId) => void }) {
  const [today] = useState(() => localDateKey())
  const summary = useApiQuery(() => operationsApi.getDashboardSummary(today), today)

  let body
  if (summary.data) body = <SummaryView summary={summary.data} onNavigate={onNavigate} />
  else if (summary.error && isPendingService(summary.error)) body = <ResourceOverview onNavigate={onNavigate} />
  else if (summary.error) body = <LoadError error={summary.error} onRetry={summary.reload} what="el resumen" />
  else body = <LoadingBlock label="Cargando el resumen" />

  return <>
    <PageHeading
      title="Resumen"
      description={role === "admin" ? "Qué está pasando en la operación y qué necesita tu atención." : "Estado de la operación del día y asignaciones por revisar."}
    />
    {body}
    {role === "admin" && (
      <Section title="Estado del sistema" subtitle="Comunicación entre la aplicación, la API y la base de datos.">
        <ConnectionStatus />
      </Section>
    )}
  </>
}

/** `GET /dashboard/summary`: cifras y alertas calculadas por el backend. */
function SummaryView({ summary, onNavigate }: { summary: DashboardSummary; onNavigate: (id: ScreenId) => void }) {
  const alerts = summary.alerts.filter((a) => a.count > 0)
  return <>
    <div className="figures">
      <Figure lead label="Asignaciones de hoy" value={summary.assignmentsToday} />
      <Figure label="Vehículos disponibles" value={summary.vehiclesAvailable} />
      <Figure label="Cuadrillas" value={summary.crews} />
      <Figure label="Microrrutas" value={summary.microroutes} />
    </div>
    {alerts.length ? (
      <Section title="Requiere atención">
        {alerts.map((a) => {
          const alert = ALERTS[a.code]
          return (
            <div className="attention" key={a.code}>
              <strong>{alert.text(a.count)}</strong>
              <Button onClick={() => onNavigate(alert.go)}>{alert.cta}</Button>
            </div>
          )
        })}
      </Section>
    ) : (
      <div className="attention attention--ok"><strong>Sin novedades por ahora</strong>No hay conflictos, vehículos detenidos ni rutas sin horario.</div>
    )}
  </>
}

/**
 * Mientras el backend no publique el resumen, muestra lo que sí se puede
 * contar con los recursos implementados. No inventa cifras de asignaciones.
 */
function ResourceOverview({ onNavigate }: { onNavigate: (id: ScreenId) => void }) {
  const vehiclesQuery = useApiQuery(fleetApi.listVehicles)
  const crewsQuery = useApiQuery(peopleApi.listCrews)
  const microroutesQuery = useApiQuery(() => routesApi.listMicroroutes())
  const vehicles = vehiclesQuery.data
  const available = figureFrom(vehiclesQuery, (rows) => rows.filter((v) => v.isAssignable).length)
  const crews = figureFrom(crewsQuery, (rows) => rows.filter((c) => c.isActive).length)
  const microroutes = figureFrom(microroutesQuery, (rows) => rows.length)

  // Solo se listan los pasos cuyo estado se conoce: si una consulta no cargó,
  // no se marca como "Hecho" ni como pendiente.
  const steps = [
    { rows: vehiclesQuery.data, label: "Registrar los vehículos", go: "fleet" as ScreenId, cta: "Ir a flota" },
    { rows: crewsQuery.data, label: "Crear las cuadrillas", go: "people" as ScreenId, cta: "Ir a personal" },
    { rows: microroutesQuery.data, label: "Definir macrorrutas y microrrutas", go: "routes" as ScreenId, cta: "Ir a rutas" },
  ].flatMap(({ rows, ...step }) => rows === undefined ? [] : [{ ...step, done: rows.length > 0 }])

  return <>
    <div className="figures">
      <Figure lead label="Vehículos disponibles" value={available.value} note={vehicles ? `de ${vehicles.length} registrados` : available.note} />
      <Figure label="Cuadrillas activas" {...crews} />
      <Figure label="Microrrutas" {...microroutes} />
    </div>
    <Section title="Asignaciones y alertas del día">
      <PendingService title="El resumen de la operación aún no está disponible" operations={["GET /dashboard/summary"]}>
        <p>Mostrará las asignaciones de hoy y las alertas de conflictos, vehículos detenidos y microrrutas sin horario.</p>
      </PendingService>
    </Section>
    {steps.some((s) => !s.done) && (
      <Section title="Para empezar" subtitle="Sigue este orden: cada paso habilita el siguiente.">
        <div className="panel">
          <ol className="steps">
            {steps.map((s) => (
              <li key={s.label}>
                <span>{s.label}</span>
                {s.done ? <Badge tone="ok">Hecho</Badge> : <Button onClick={() => onNavigate(s.go)}>{s.cta}</Button>}
              </li>
            ))}
          </ol>
        </div>
      </Section>
    )}
  </>
}
