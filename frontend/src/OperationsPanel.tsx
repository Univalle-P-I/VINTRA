import { FormEvent, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Modal, PageHeading, Section, SelectField } from "./ui"
import type { Column } from "./ui"
import { ApiError } from "./api/client"
import { fleetApi, operationsApi, peopleApi, routesApi, schedulesApi } from "./api/resources"
import type { Assignment, CreateAssignment, Schedule } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { LoadError, PendingQueryView } from "./QueryFeedback"
import { useRouteMapData } from "./useRouteMapData"
import MapView from "./MapView"
import { localDateKey } from "./domain"

const PAGE_LIMIT = 100
const STATUS_LABEL: Record<Assignment["assignmentStatus"], string> = {
  SCHEDULED: "Programada", IN_PROGRESS: "En curso", COMPLETED: "Completada", CANCELLED: "Cancelada",
}
const STATUS_TONE: Record<Assignment["assignmentStatus"], "ok" | "info" | "warn" | "neutral"> = {
  SCHEDULED: "info", IN_PROGRESS: "warn", COMPLETED: "ok", CANCELLED: "neutral",
}
const CONFLICT_LABEL: Record<string, string> = {
  CREW_OVERLAP: "Cuadrilla repetida", VEHICLE_OVERLAP: "Vehículo repetido",
  DRIVER_OVERLAP: "Conductor repetido", MICROROUTE_OVERLAP: "Microrruta repetida",
}
const fmt = (iso: string) => new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })
const shortId = (id: string) => id.slice(-8)

function Metric({ label, value, note, lead = false }: { label: string; value: number | undefined; note?: string; lead?: boolean }) {
  return <div className={lead ? "figure figure--lead" : "figure"}>
    <strong aria-label={`${label}: ${value ?? "sin dato"}`}>{value ?? "—"}</strong>
    <span>{label}</span>
    {(note || value === undefined) && <span className="figure-note">{note ?? "Cargando…"}</span>}
  </div>
}

const queryNote = (error: ApiError | null) => error ? (error.status === 404 ? "Servicio pendiente" : "No se pudo cargar") : undefined

/** El backend debe incluir una asociación por día; el esquema actual solo da daysOfWeek. */
type ScheduleWithDayIds = Schedule & { days?: { dayOfWeek: number; microrouteScheduleId: string }[] }

function dayRange(date: string): { from: string; to: string } {
  const [year, month, day] = date.split("-").map(Number)
  return { from: new Date(year, month - 1, day).toISOString(), to: new Date(year, month - 1, day + 1).toISOString() }
}

function dayOfWeek(date: string): number {
  const [year, month, day] = date.split("-").map(Number)
  const dayNumber = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return dayNumber === 0 ? 7 : dayNumber
}

export default function OperationsPanel({ canManage = true }: { canManage?: boolean }) {
  const [filters, setFilters] = useState({ date: "", crewId: "", vehicleId: "", microrouteId: "" })
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ driverId: "", vehicleId: "", date: localDateKey(), scheduleId: "" })
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const filterQuery = useMemo(() => ({
    ...(filters.date ? dayRange(filters.date) : {}),
    crewId: filters.crewId || undefined,
    vehicleId: filters.vehicleId || undefined,
    microrouteId: filters.microrouteId || undefined,
    limit: PAGE_LIMIT,
  }), [filters])
  const assignmentsQuery = useApiQuery(() => operationsApi.listAssignments(filterQuery), JSON.stringify(filterQuery))
  const crewsQuery = useApiQuery(peopleApi.listCrews)
  const vehiclesQuery = useApiQuery(fleetApi.listVehicles)
  const driversQuery = useApiQuery(peopleApi.listDrivers)
  const microroutesQuery = useApiQuery(() => routesApi.listMicroroutes())
  const schedulesQuery = useApiQuery(schedulesApi.listSchedules)
  const routeMap = useRouteMapData()
  const assignments = assignmentsQuery.data ?? []
  const crews = crewsQuery.data ?? []
  const vehicles = vehiclesQuery.data ?? []
  const drivers = (driversQuery.data ?? []).filter((driver) => driver.isActive)
  const microroutes = microroutesQuery.data ?? []
  const schedules = schedulesQuery.data ?? []
  const activeVehicles = vehicles.filter((vehicle) => vehicle.isAssignable)
  const selectedDay = dayOfWeek(draft.date)
  const eligibleSchedules = (schedules as ScheduleWithDayIds[]).filter((schedule) => schedule.isActive && schedule.daysOfWeek.includes(selectedDay))
  const selectedSchedule = eligibleSchedules.find((schedule) => schedule.id === draft.scheduleId)
  const microrouteScheduleId = selectedSchedule?.days?.find((day) => day.dayOfWeek === selectedDay)?.microrouteScheduleId
  const setFilter = (key: keyof typeof filters) => (value: string) => setFilters((current) => ({ ...current, [key]: value }))

  function closeForm() {
    setOpen(false)
    setDraft({ driverId: "", vehicleId: "", date: localDateKey(), scheduleId: "" })
    setFormError("")
  }

  async function saveAssignment(event: FormEvent) {
    event.preventDefault()
    setFormError("")
    if (!draft.driverId || !draft.vehicleId || !draft.date || !selectedSchedule) {
      setFormError("Selecciona conductor, vehículo, fecha y horario.")
      return
    }
    if (!microrouteScheduleId) {
      setFormError("El horario todavía no entrega el identificador de su asociación con este día. Sebas debe publicar microrouteScheduleId en GET /schedules antes de habilitar el envío.")
      return
    }
    const startTime = selectedSchedule.startTime.slice(0, 8)
    const endTime = selectedSchedule.endTime.slice(0, 8)
    const payload: CreateAssignment = {
      driverId: draft.driverId,
      vehicleId: draft.vehicleId,
      microrouteScheduleId,
      scheduledStartAt: `${draft.date}T${startTime}-05:00`,
      scheduledEndAt: `${draft.date}T${endTime}-05:00`,
      assignmentStatus: "SCHEDULED",
    }
    setSaving(true)
    try {
      await operationsApi.createAssignment(payload)
      closeForm()
      assignmentsQuery.reload()
    } catch (error) {
      setFormError(error instanceof ApiError && error.status === 409
        ? "La asignación se cruza con la disponibilidad de un conductor, cuadrilla o vehículo. Revisa los datos e intenta de nuevo."
        : error instanceof Error ? error.message : "No se pudo crear la asignación.")
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<Assignment>[] = [
    { header: "Microrruta", render: (a) => <strong>{a.microroute?.name ?? "—"}</strong> },
    { header: "Cuadrilla", render: (a) => a.crew?.name ?? "Sin cuadrilla" },
    { header: "Conductor", render: (a) => shortId(a.driverId) },
    { header: "Vehículo", render: (a) => a.vehicle?.plate ?? "—" },
    { header: "Inicio", render: (a) => fmt(a.scheduledStartAt) },
    { header: "Fin", render: (a) => fmt(a.scheduledEndAt) },
    { header: "Estado", render: (a) => <Badge tone={STATUS_TONE[a.assignmentStatus]}>{STATUS_LABEL[a.assignmentStatus]}</Badge> },
    { header: "Revisión", render: (a) => a.conflicts?.length
      ? <div className="actions">{a.conflicts.map((conflict) => <Badge key={conflict} tone="warn">{CONFLICT_LABEL[conflict] ?? conflict}</Badge>)}</div>
      : <Badge tone="ok">Sin conflictos</Badge> },
  ]

  return <>
    <PageHeading
      title="Gestión de operación"
      description="Cada asignación une a un conductor (y su cuadrilla), un horario de microrruta y un vehículo."
      action={canManage ? <Button icon="plus" primary onClick={() => setOpen(true)}>Nueva asignación</Button> : undefined}
    />

    <div className="figures">
      <Metric lead label="Asignaciones listadas" value={assignmentsQuery.data?.length} note={queryNote(assignmentsQuery.error)} />
      <Metric label="En curso" value={assignmentsQuery.data?.filter((a) => a.assignmentStatus === "IN_PROGRESS").length} note={queryNote(assignmentsQuery.error)} />
      <Metric label="Con conflictos" value={assignmentsQuery.data?.filter((a) => a.conflicts?.length).length} note={queryNote(assignmentsQuery.error)} />
    </div>

    <Section title="Asignaciones">
      <div className="filters">
        <Field label="Fecha" type="date" value={filters.date} onChange={setFilter("date")} />
        <SelectField label="Cuadrilla" value={filters.crewId} onChange={setFilter("crewId")}><option value="">Todas</option>{crews.map((crew) => <option key={crew.id} value={crew.id}>{crew.name}</option>)}</SelectField>
        <SelectField label="Vehículo" value={filters.vehicleId} onChange={setFilter("vehicleId")}><option value="">Todos</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plate}</option>)}</SelectField>
        <SelectField label="Microrruta" value={filters.microrouteId} onChange={setFilter("microrouteId")}><option value="">Todas</option>{microroutes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}</SelectField>
      </div>
      <PendingQueryView query={assignmentsQuery} what="las asignaciones" title="Las asignaciones aún no están disponibles" operations={["GET /assignments"]}>
        {(rows) => <>
          {rows.length >= PAGE_LIMIT && <p className="muted" role="status">Se muestran hasta {PAGE_LIMIT} asignaciones. Usa los filtros para acotar la búsqueda.</p>}
          <DataTable caption="Asignaciones de operación" columns={columns} rows={rows} empty={<EmptyState title={Object.values(filters).some(Boolean) ? "Ninguna asignación coincide con los filtros" : "Todavía no hay asignaciones"}><p>Las asignaciones aparecerán aquí cuando se creen o consulten desde el sistema.</p></EmptyState>} />
        </>}
      </PendingQueryView>
    </Section>

    <Section title="Seguimiento en el mapa" subtitle="Trazados de rutas. Las posiciones de vehículos llegarán cuando el backend publique el endpoint correspondiente.">
      {routeMap.error && <LoadError what="rutas y barrios para el mapa" error={routeMap.error} onRetry={routeMap.reload} />}
      <MapView data={routeMap.data} label="Mapa de seguimiento de Buenaventura" />
      <p className="muted">Se consultan las rutas existentes. No se llama a <code>GET /map-data</code> mientras siga pendiente.</p>
    </Section>

    {open && <Modal title="Nueva asignación" onClose={closeForm}>
      <form noValidate onSubmit={saveAssignment}>
        <div className="form-grid">
          <SelectField label="Conductor" required value={draft.driverId} onChange={(driverId) => setDraft((current) => ({ ...current, driverId }))}>
            <option value="">Seleccionar</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>Conductor {shortId(driver.userAccountId)}{driver.crewId ? ` · ${crews.find((crew) => crew.id === driver.crewId)?.name ?? "Con cuadrilla"}` : " · Sin cuadrilla"}</option>)}
          </SelectField>
          <SelectField label="Vehículo" required value={draft.vehicleId} onChange={(vehicleId) => setDraft((current) => ({ ...current, vehicleId }))}>
            <option value="">Seleccionar</option>{activeVehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plate}</option>)}
          </SelectField>
          <Field label="Fecha" required type="date" value={draft.date} onChange={(date) => setDraft((current) => ({ ...current, date, scheduleId: "" }))} />
          <SelectField label="Horario de microrruta" required value={draft.scheduleId} onChange={(scheduleId) => setDraft((current) => ({ ...current, scheduleId }))}>
            <option value="">Seleccionar</option>{eligibleSchedules.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.name ?? "Horario"} · {schedule.startTime.slice(0, 5)}–{schedule.endTime.slice(0, 5)} · {schedule.microrouteName ?? microroutes.find((route) => route.id === schedule.microrouteId)?.name ?? "Microrruta"}</option>)}
          </SelectField>
        </div>
        {driversQuery.data && !drivers.length && <p className="attention">No hay conductores activos disponibles para asignar.</p>}
        {vehiclesQuery.data && !activeVehicles.length && <p className="attention">No hay vehículos activos y disponibles.</p>}
        {schedulesQuery.data && !eligibleSchedules.length && <p className="attention">No hay horario activo para el día seleccionado.</p>}
        {driversQuery.error && <LoadError what="los conductores" error={driversQuery.error} onRetry={driversQuery.reload} />}
        {vehiclesQuery.error && <LoadError what="los vehículos" error={vehiclesQuery.error} onRetry={vehiclesQuery.reload} />}
        {schedulesQuery.error && <LoadError what="los horarios" error={schedulesQuery.error} onRetry={schedulesQuery.reload} />}
        {selectedSchedule && !microrouteScheduleId && <p className="attention"><strong>Falta un dato del contrato</strong>GET /schedules debe incluir el <code>microrouteScheduleId</code> de cada día. No se enviará <code>schedule.id</code> como sustituto.</p>}
        {formError && <p className="form-alert" role="alert">{formError}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving || !microrouteScheduleId || !draft.driverId || !draft.vehicleId || !selectedSchedule}>{saving ? "Guardando…" : "Guardar asignación"}</Button>
          <Button onClick={closeForm}>Cancelar</Button>
        </div>
      </form>
    </Modal>}
  </>
}
