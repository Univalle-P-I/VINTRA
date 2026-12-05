import { useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Figure, PageHeading, Section, SelectField } from "./ui"
import type { Column } from "./ui"
import { ASSIGNMENTS_PAGE_LIMIT, fleetApi, operationsApi, peopleApi, routesApi } from "./api/resources"
import type { AssignmentFilters } from "./api/resources"
import type { Assignment } from "./api/types"
import { CONFLICT_LABEL, STATUS_LABEL, STATUS_TONE, dayRange } from "./assignments"
import { useApiQuery } from "./api/useApiQuery"
import { PendingService, QueryView } from "./QueryFeedback"
import { useOperationalMapData } from "./route-map"
import { figureFrom } from "./figures"
import { OperationalMapView } from "./RolePanels"

const fmt = (iso: string) => new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })

export default function OperationsPanel({ canManage = true }: { canManage?: boolean }) {
  const [filters, setFilters] = useState({ date: "", crewId: "", vehicleId: "", microrouteId: "" })
  const query = useMemo<AssignmentFilters>(() => ({
    ...(filters.date ? dayRange(filters.date) : {}),
    crewId: filters.crewId || undefined,
    vehicleId: filters.vehicleId || undefined,
    microrouteId: filters.microrouteId || undefined,
  }), [filters])
  const assignmentsQuery = useApiQuery(() => operationsApi.listAssignments(query), JSON.stringify(query))
  const crews = useApiQuery(peopleApi.listCrews).data ?? []
  const vehicles = useApiQuery(fleetApi.listVehicles).data ?? []
  const microroutes = useApiQuery(() => routesApi.listMicroroutes()).data ?? []
  const map = useOperationalMapData()

  const listed = figureFrom(assignmentsQuery, (rows) => rows.length)
  const inProgress = figureFrom(assignmentsQuery, (rows) => rows.filter((a) => a.assignmentStatus === "IN_PROGRESS").length)
  const withConflicts = figureFrom(assignmentsQuery, (rows) => rows.filter((a) => a.conflicts?.length).length)
  const set = (k: keyof typeof filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }))

  const columns: Column<Assignment>[] = [
    { header: "Microrruta", render: (a) => <strong>{a.microroute?.name ?? "—"}</strong> },
    { header: "Cuadrilla", render: (a) => a.crew?.name ?? "Sin cuadrilla" },
    { header: "Vehículo", render: (a) => a.vehicle?.plate ?? "—" },
    { header: "Inicio", render: (a) => fmt(a.scheduledStartAt) },
    { header: "Fin", render: (a) => fmt(a.scheduledEndAt) },
    { header: "Estado", render: (a) => <Badge tone={STATUS_TONE[a.assignmentStatus]}>{STATUS_LABEL[a.assignmentStatus]}</Badge> },
    {
      header: "Revisión",
      render: (a) => a.conflicts?.length
        ? <div className="actions">{a.conflicts.map((c) => <Badge key={c} tone="warn">{CONFLICT_LABEL[c] ?? c}</Badge>)}</div>
        : <Badge tone="ok">Sin conflictos</Badge>,
    },
  ]

  return <>
    <PageHeading
      title="Gestión de operación"
      description="Cada asignación une a un conductor (y su cuadrilla), un horario de microrruta y un vehículo."
      action={canManage ? <Button disabled icon="plus" primary>Nueva asignación</Button> : undefined}
    />
    {canManage && (
      <div className="attention">
        <strong>Crear asignaciones aún no está disponible</strong>
        Para crear una asignación hay que elegir el día concreto del horario de la microrruta, y el servicio de horarios todavía no lo entrega.
      </div>
    )}

    <div className="figures">
      <Figure lead label="Asignaciones listadas" {...listed} />
      <Figure label="En curso" {...inProgress} />
      <Figure label="Con conflictos" value={withConflicts.value} note={withConflicts.value ? "Revisa los horarios repetidos" : withConflicts.note} />
    </div>

    <Section title="Asignaciones">
      <div className="filters">
        <Field label="Fecha" type="date" value={filters.date} onChange={set("date")} />
        <SelectField label="Cuadrilla" value={filters.crewId} onChange={set("crewId")}><option value="">Todas</option>{crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField>
        <SelectField label="Vehículo" value={filters.vehicleId} onChange={set("vehicleId")}><option value="">Todos</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate}</option>)}</SelectField>
        <SelectField label="Microrruta" value={filters.microrouteId} onChange={set("microrouteId")}><option value="">Todas</option>{microroutes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</SelectField>
      </div>
      <QueryView query={assignmentsQuery} what="las asignaciones" pending={<PendingService title="Las asignaciones aún no están disponibles" operations={["GET /assignments", "POST /assignments"]} />}>
        {(rows) => <>
          {rows.length >= ASSIGNMENTS_PAGE_LIMIT && (
            <p className="muted" role="status">Se muestran las primeras {ASSIGNMENTS_PAGE_LIMIT} asignaciones. Usa los filtros para acotar la búsqueda.</p>
          )}
          <DataTable caption="Asignaciones de operación" columns={columns} rows={rows} empty={
            <EmptyState title={Object.values(filters).some(Boolean) ? "Ninguna asignación coincide con los filtros" : "Todavía no hay asignaciones"}>
              <p>{Object.values(filters).some(Boolean) ? "Cambia o limpia los filtros para ver más resultados." : "Las asignaciones aparecerán aquí cuando se creen."}</p>
            </EmptyState>} />
        </>}
      </QueryView>
    </Section>

    <Section
      title="Seguimiento en el mapa"
      subtitle={map.live ? "Rutas, barrios y posiciones registradas de las asignaciones." : "Trazados de las rutas. Las posiciones en vivo llegarán con GET /map-data."}
    >
      <OperationalMapView map={map} label="Mapa de seguimiento de Buenaventura" />
    </Section>
  </>
}
